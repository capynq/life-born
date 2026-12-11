import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { GalaxyBorders, OUTLINE_BINS, OUTLINE_LEN, binAngle, profileOf } from '../src/render/galaxyBorders'
import { C } from '../src/render/palette'
import { Kind } from '../src/sim/bodies'
import { GalaxyTracker } from '../src/galaxies/tracker'
import { MORPH_WINS, settleMorph, type MorphTrack, type Morphology } from '../src/galaxies/morphology'
import type { Galaxy } from '../src/galaxies/tracker'
import type { FrameBodies } from '../src/galaxies/membership'

const STEP_MS = 20
const SETTLE_MS = 1200

interface Star {
  x: number
  y: number
  mass?: number
  id: number
}

function viewOf(stars: Star[]): FrameBodies {
  return {
    count: stars.length,
    kind: Uint8Array.from(stars, () => Kind.Star),
    x: Float64Array.from(stars, (s) => s.x),
    y: Float64Array.from(stars, (s) => s.y),
    id: Uint32Array.from(stars, (s) => s.id),
    mass: Float64Array.from(stars, (s) => s.mass ?? 1),
  }
}

function ringOf(cx: number, cy: number, n: number, spread: number, firstId: number): Star[] {
  const out: Star[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function establishedGalaxy(uid: number, stars: Star[]): Galaxy {
  return {
    uid,
    established: true,
    members: new Set(stars.map((s) => s.id)),
    count: stars.length,
  } as unknown as Galaxy
}

function insidePolygon(x: number, y: number, poly: readonly { x: number; y: number }[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function countIndex(fb: Framebuffer, index: number): number {
  let n = 0
  for (let k = 0; k < fb.pixels.length; k++) {
    if (fb.pixels[k] === index) {
      n++
    }
  }
  return n
}

function runFor(borders: GalaxyBorders, stars: Star[], galaxies: readonly Galaxy[], fromMs: number, toMs: number, highlight: number | null = null): number {
  let t = fromMs
  const view = viewOf(stars)
  while (t <= toMs) {
    borders.clockMs = () => t
    borders.update(view, galaxies, 10, t, highlight)
    t += STEP_MS
  }
  return t - STEP_MS
}

describe('one smooth outline per galaxy', () => {
  test('two separated member clumps of one galaxy give one closed outline', () => {
    const left = ringOf(-60, 0, 12, 6, 1)
    const right = ringOf(60, 0, 12, 6, 100)
    const stars = [...left, ...right]
    const px = Float64Array.from(stars, (s) => s.x)
    const py = Float64Array.from(stars, (s) => s.y)
    const profile = new Float64Array(OUTLINE_LEN)
    profileOf(px, py, stars.length, 0, 0, 10, profile)
    const cx = profile[OUTLINE_BINS]
    const cy = profile[OUTLINE_BINS + 1]
    const ring = Array.from({ length: OUTLINE_BINS }, (_, b) => ({ x: cx + profile[b] * Math.cos(binAngle(b)), y: cy + profile[b] * Math.sin(binAngle(b)) }))
    expect(ring.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true)
    for (const star of [left[0], right[0], { x: 0, y: 0 }]) {
      expect(insidePolygon(star.x, star.y, ring)).toBe(true)
    }

    const camera = new Camera()
    camera.setView(400, 240)
    camera.zoom = 1
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    runFor(borders, stars, [establishedGalaxy(1, stars)], 0, SETTLE_MS, 1)
    const fb = new Framebuffer(400, 240)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    const stats = borders.lastStats()
    expect(stats.map((s) => s.contours)).toEqual([1])
    expect(countIndex(fb, C.cyan)).toBeGreaterThan(0)
  })

  test('a ghost track draws no outline', () => {
    const camera = new Camera()
    camera.setView(300, 300)
    camera.zoom = 2
    const stars = ringOf(0, 0, 20, 12, 1)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    const end = runFor(borders, stars, [establishedGalaxy(1, stars)], 0, SETTLE_MS)
    runFor(borders, stars, [], end + STEP_MS, end + STEP_MS + 200)
    const fb = new Framebuffer(300, 300)
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
    expect(borders.lastStats().length).toBe(0)
    expect(countIndex(fb, C.teal) + countIndex(fb, C.cyan)).toBe(0)
  })

  test('one far runaway star does not spike the curve', () => {
    const body = ringOf(0, 0, 30, 10, 1)
    const runaway: Star = { x: 2000, y: 0, id: 99 }
    const camera = new Camera()
    camera.setView(400, 400)
    camera.zoom = 1

    const alone = new GalaxyBorders()
    alone.statsEnabled = true
    runFor(alone, body, [establishedGalaxy(1, body)], 0, SETTLE_MS)
    alone.draw(new Framebuffer(400, 400), camera, 1)
    const withoutStar = alone.lastStats()[0].maxRadiusPx

    const stars = [...body, runaway]
    const spiked = new GalaxyBorders()
    spiked.statsEnabled = true
    runFor(spiked, stars, [establishedGalaxy(1, stars)], 0, SETTLE_MS)
    spiked.draw(new Framebuffer(400, 400), camera, 1)
    const withStar = spiked.lastStats()[0].maxRadiusPx

    expect(withStar).toBeLessThan(withoutStar * 1.1)
  })

  test('the outline eases rather than jumps between recomputes', () => {
    const camera = new Camera()
    camera.setView(400, 400)
    camera.zoom = 2
    const tight = ringOf(0, 0, 24, 10, 1)
    const wide = ringOf(0, 0, 24, 40, 1)

    const target = new GalaxyBorders()
    target.statsEnabled = true
    runFor(target, wide, [establishedGalaxy(1, wide)], 0, SETTLE_MS)
    target.draw(new Framebuffer(400, 400), camera, 1)
    const finalRadius = target.lastStats()[0].radiusPx

    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    const end = runFor(borders, tight, [establishedGalaxy(1, tight)], 0, SETTLE_MS)
    borders.draw(new Framebuffer(400, 400), camera, 1)
    const before = borders.lastStats()[0].radiusPx

    borders.clockMs = () => end + STEP_MS
    borders.update(viewOf(wide), [establishedGalaxy(1, wide)], 10, end + STEP_MS, null)
    borders.draw(new Framebuffer(400, 400), camera, 1)
    const afterOneStep = borders.lastStats()[0].radiusPx

    expect(afterOneStep).toBeGreaterThan(before)
    expect((afterOneStep - before) / (finalRadius - before)).toBeLessThan(0.1)

    runFor(borders, wide, [establishedGalaxy(1, wide)], end + 2 * STEP_MS, end + 2 * STEP_MS + 4000)
    borders.draw(new Framebuffer(400, 400), camera, 1)
    const settled = borders.lastStats()[0].radiusPx
    expect(Math.abs(settled - finalRadius) / finalRadius).toBeLessThan(0.02)
  })
})

describe('morphology hysteresis', () => {
  test('morphology needs 3 wins to change class', () => {
    expect(MORPH_WINS).toBe(3)
    let track: MorphTrack | undefined = { morph: 'DISC', pending: 'DISC', wins: 0 }
    track = settleMorph(track, 'ELLIPTICAL')
    expect(track.morph).toBe('DISC')
    track = settleMorph(track, 'ELLIPTICAL')
    expect(track.morph).toBe('DISC')
    track = settleMorph(track, 'ELLIPTICAL')
    expect(track.morph).toBe('ELLIPTICAL')
  })

  test('a break in the run restarts the count', () => {
    let track: MorphTrack | undefined = { morph: 'DISC', pending: 'DISC', wins: 0 }
    const seen: Morphology[] = ['ELLIPTICAL', 'ELLIPTICAL', 'DISC', 'ELLIPTICAL', 'ELLIPTICAL']
    for (const observed of seen) {
      track = settleMorph(track, observed)
    }
    expect(track.morph).toBe('DISC')
  })

  test('a save without morphology state still imports', () => {
    const legacy = { ...new GalaxyTracker(7).exportState(), morphs: undefined }
    const tracker = new GalaxyTracker(7)
    expect(() => tracker.importState(legacy)).not.toThrow()
  })
})

describe('picking a galaxy by its outline', () => {
  function drawn(zoom: number): { borders: GalaxyBorders; camera: Camera } {
    const camera = new Camera()
    camera.setView(400, 240)
    camera.zoom = zoom
    const stars = ringOf(0, 0, 30, 10, 1)
    const borders = new GalaxyBorders()
    runFor(borders, stars, [establishedGalaxy(7, stars)], 0, SETTLE_MS)
    borders.draw(new Framebuffer(400, 240), camera, 1)
    return { borders, camera }
  }

  test('a point inside the drawn outline, or just outside it, picks the galaxy; a far point picks nothing', () => {
    const { borders, camera } = drawn(2)
    const cx = camera.worldToScreenX(0)
    const cy = camera.worldToScreenY(0)
    expect(borders.galaxyAt(camera, cx + 4, cy)).toBe(7)
    expect(borders.galaxyAt(camera, cx + 20, cy)).toBe(7)
    expect(borders.galaxyAt(camera, cx + 150, cy)).toBeNull()
  })

  test('an outline that was not drawn visibly picks nothing', () => {
    const { borders, camera } = drawn(2)
    borders.draw(new Framebuffer(400, 240), camera, 0)
    expect(borders.galaxyAt(camera, camera.worldToScreenX(0), camera.worldToScreenY(0))).toBeNull()
  })
})
