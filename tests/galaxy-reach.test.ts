import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { FAR_OUTLINE_DIM, GalaxyBorders, OUTLINE_BINS, OUTLINE_FULL_PX, OUTLINE_SHOW_PX, outlineVisibility, REACH_PERCENTILE, reachProfileOf, tidalRadius } from '../src/render/galaxyBorders'
import { nearImage } from '../src/render/period'
import type { FrameBodies } from '../src/galaxies/membership'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'
import { galaxyCardLines } from '../src/ui/describe'

const PERIOD = 1000
const LINK = 10
const SIM_FRAME_MS = 1000
const JITTER_MAX_PX = 4

interface Star {
  x: number
  y: number
  id: number
}

function diskOf(cx: number, cy: number, n: number, spread: number, firstId: number): Star[] {
  const out: Star[] = []
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996
    const r = spread * Math.sqrt((k + 0.5) / n)
    out.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), id: firstId + k })
  }
  return out
}

function galaxyOf(uid: number, members: Star[], cx: number, cy: number, stellarMass = members.length): Galaxy {
  return {
    uid,
    established: true,
    members: new Set(members.map((s) => s.id)),
    count: members.length,
    cx,
    cy,
    stellarMass,
    radius: 60,
  } as unknown as Galaxy
}

function viewOf(stars: Star[], camX: number, camY: number, period: number): FrameBodies {
  return {
    count: stars.length,
    kind: Uint8Array.from(stars, () => Kind.Star),
    x: Float64Array.from(stars, (s) => nearImage(s.x, camX, period)),
    y: Float64Array.from(stars, (s) => nearImage(s.y, camY, period)),
    id: Uint32Array.from(stars, (s) => s.id),
    mass: Float64Array.from(stars, () => 1),
  }
}

function binOf(x: number, y: number): number {
  return Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(y, x) + Math.PI) / (Math.PI * 2)) * OUTLINE_BINS))
}

describe('reach radius', () => {
  test('the 90th-percentile reach encloses about 90% of members', () => {
    const members = diskOf(0, 0, 2000, 30, 1)
    const px = Float64Array.from(members, (s) => s.x)
    const py = Float64Array.from(members, (s) => s.y)
    const reach = new Float64Array(OUTLINE_BINS)
    const kept = reachProfileOf(px, py, members.length, 0, 0, 0, Infinity, reach)
    expect(kept).toBe(members.length)
    let inside = 0
    for (const s of members) {
      if (Math.hypot(s.x, s.y) <= reach[binOf(s.x, s.y)]) {
        inside++
      }
    }
    const share = inside / members.length
    expect(REACH_PERCENTILE).toBe(0.9)
    expect(share).toBeGreaterThan(0.86)
    expect(share).toBeLessThan(0.94)
  })

  test('members beyond the tidal radius are never used, and the reach never exceeds it', () => {
    const near = diskOf(0, 0, 200, 10, 1)
    const far = diskOf(0, 0, 5, 50, 1000)
    const all = [...near, ...far]
    const out = new Float64Array(OUTLINE_BINS)
    const tidal = 20
    const kept = reachProfileOf(Float64Array.from(all, (s) => s.x), Float64Array.from(all, (s) => s.y), all.length, 0, 0, LINK, tidal, out)
    expect(kept).toBe(all.filter((s) => Math.hypot(s.x, s.y) <= tidal).length)
    expect(kept).toBeLessThan(all.length)
    for (let b = 0; b < OUTLINE_BINS; b++) {
      expect(out[b]).toBeLessThanOrEqual(tidal + 1e-9)
    }
  })

  test('the tidal radius is D (m / 3M)^(1/3) against the nearest heavier galaxy, with minimum-image distance', () => {
    const g = galaxyOf(1, [], 0, 0, 1)
    const heavy = galaxyOf(2, [], 100, 0, 27)
    expect(tidalRadius(g, [g, heavy], 0)).toBeCloseTo(100 * Math.cbrt(1 / 81), 9)

    const wrapped = galaxyOf(3, [], 480, 0, 8)
    const across = galaxyOf(4, [], -480, 0, 27)
    expect(tidalRadius(wrapped, [wrapped, across], PERIOD)).toBeCloseTo(40 * Math.cbrt(8 / 81), 9)

    const lighter = galaxyOf(5, [], 50, 0, 0.5)
    expect(tidalRadius(g, [g, lighter], 0)).toBe(Infinity)
  })
})

describe('reach easing and focus', () => {
  for (const fps of [60, 120]) {
    test(`the reach moves at most ${JITTER_MAX_PX} px per frame under membership jitter at ${fps} fps`, () => {
      const camera = new Camera()
      camera.setView(800, 600)
      camera.zoom = 1
      const core = diskOf(0, 0, 40, 300, 1)
      const outer = diskOf(0, 0, 12, 450, 1000)
      const all = [...core, ...outer]
      const heavy = galaxyOf(2, [], 100000, 0, 1e6)
      const borders = new GalaxyBorders()
      borders.statsEnabled = true
      const frameMs = 1000 / fps
      let prev = Number.NaN
      let worst = 0
      for (let f = 0; f < 3 * fps; f++) {
        const members = f % 2 === 0 ? [...core, ...outer.slice(0, 6)] : [...core, ...outer.slice(6)]
        const galaxy = galaxyOf(1, members, 0, 0)
        borders.clockMs = () => f * frameMs
        borders.update(viewOf(all, camera.x, camera.y, 0), [galaxy, heavy], LINK, f * SIM_FRAME_MS, 1)
        borders.show(camera, 1)
        const s = borders.lastStats()[0]
        if (s === undefined) {
          expect(f).toBeLessThan(fps)
          prev = Number.NaN
          continue
        }
        const reach = s.reachMaxPx
        if (f >= fps && !Number.isNaN(prev)) {
          worst = Math.max(worst, Math.abs(reach - prev))
        }
        prev = reach
      }
      expect(worst).toBeLessThanOrEqual(JITTER_MAX_PX)
    })
  }

  test('only the pointed or chosen galaxy is lit, and it comes in and goes out over real time', () => {
    const stars = diskOf(0, 0, 200, 40, 1)
    const galaxy = galaxyOf(1, stars, 0, 0)
    const borders = new GalaxyBorders()
    let ms = 0
    const run = (forMs: number, highlight: number | null): number => {
      for (const end = ms + forMs; ms < end; ms += 16) {
        borders.clockMs = () => ms
        borders.update(viewOf(stars, 0, 0, 0), [galaxy], LINK, ms, highlight)
      }
      return borders.edgeOf(1)!.focus
    }
    expect(run(500, null)).toBe(0)
    expect(borders.standBack(9999)).toBe(0)
    const early = run(64, 1)
    expect(early).toBeGreaterThan(0)
    expect(early).toBeLessThan(0.3)
    expect(run(400, 1)).toBeGreaterThan(0.55)
    expect(run(2000, 1)).toBeGreaterThan(0.98)
    expect(borders.standBack(9999)).toBeGreaterThan(0.98)
    expect(borders.standBack(1)).toBe(0)
    expect(run(400, null)).toBeLessThan(0.45)
    expect(run(3000, null)).toBeLessThan(0.01)
    expect(borders.standBack(9999)).toBe(0)
  })

  test('a pick that moves from one galaxy to another holds the rest still, and a regroup does not start it again', () => {
    const a = diskOf(0, 0, 40, 30, 1)
    const b = diskOf(300, 0, 40, 30, 1000)
    const borders = new GalaxyBorders()
    let ms = 0
    const run = (frames: number, highlight: number, each: () => void): void => {
      for (let f = 0; f < frames; f++, ms += 16) {
        borders.clockMs = () => ms
        borders.update(viewOf([...a, ...b], 0, 0, 0), [galaxyOf(1, a, 0, 0), galaxyOf(2, b, 300, 0)], LINK, ms, highlight)
        each()
      }
    }
    run(300, 1, () => undefined)
    run(120, 2, () => expect(borders.standBack(9999)).toBeGreaterThan(0.98))
    expect(borders.standBack(1)).toBeGreaterThan(0.95)
    expect(borders.standBack(1000)).toBeLessThan(0.05)
  })

  test('with the box on, members past the 2-radius gather cut still set the reach and the outer count', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const core = diskOf(0, 0, 200, 20, 1)
    const far: Star[] = Array.from({ length: 60 }, (_, k) => ({ x: 100 * Math.cos(k * 0.1047), y: 100 * Math.sin(k * 0.1047), id: 1000 + k }))
    const strays: Star[] = Array.from({ length: 6 }, (_, k) => ({ x: 400 * Math.cos(k * 1.047), y: 400 * Math.sin(k * 1.047), id: 2000 + k }))
    const all = [...core, ...far, ...strays]
    const galaxy = { ...galaxyOf(1, all, 0, 0), radius: 30 } as Galaxy
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    for (let f = 0; f < 80; f++) {
      borders.clockMs = () => f * 16
      borders.update(viewOf(all, camera.x, camera.y, PERIOD), [galaxy], LINK, f * 16, null, PERIOD)
    }
    borders.show(camera, 1)
    const stat = borders.lastStats()[0]
    expect(stat.maxRadiusPx).toBeLessThan(60)
    expect(stat.reachMaxPx).toBeGreaterThan(90)
    expect(stat.reachMaxPx).toBeLessThan(130)
    expect(borders.outerCountOf(1)!).toBeGreaterThanOrEqual(far.length + strays.length)
  })

  test('the outer-halo count is the number of drawn members beyond the disc line', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const core = diskOf(0, 0, 200, 20, 1)
    const far: Star[] = Array.from({ length: 10 }, (_, k) => ({ x: 100 * Math.cos(k * 0.6283), y: 100 * Math.sin(k * 0.6283), id: 1000 + k }))
    const galaxy = galaxyOf(1, [...core, ...far], 0, 0)
    const borders = new GalaxyBorders()
    for (let f = 0; f < 80; f++) {
      borders.clockMs = () => f * 16
      borders.update(viewOf([...core, ...far], camera.x, camera.y, 0), [galaxy], LINK, f * 16, null)
    }
    const outer = borders.outerCountOf(1)
    expect(outer).toBeDefined()
    expect(outer!).toBeGreaterThanOrEqual(far.length)
    expect(outer!).toBeLessThanOrEqual(far.length + 0.4 * core.length)
    expect(borders.outerCountOf(99)).toBeUndefined()
  })
})

describe('outline visibility from afar', () => {
  test('outlines are full at normal zoom, appear with their label on screen, and stay dim as galaxies become glows', () => {
    expect(outlineVisibility(OUTLINE_SHOW_PX / 2, 1)).toBe(1)
    expect(outlineVisibility(OUTLINE_SHOW_PX / 2, 0)).toBe(0)
    expect(outlineVisibility(OUTLINE_FULL_PX, 0)).toBeCloseTo(FAR_OUTLINE_DIM, 9)
    const mid = (OUTLINE_SHOW_PX + OUTLINE_FULL_PX) / 2
    expect(outlineVisibility(mid, 0)).toBeGreaterThan(0)
    expect(outlineVisibility(mid, 0)).toBeLessThan(FAR_OUTLINE_DIM)
    expect(outlineVisibility(OUTLINE_FULL_PX, 0.5)).toBeGreaterThanOrEqual(0.5)
  })
})

describe('card line', () => {
  test('the card shows the outer-halo count in plain words, and nothing when it is unknown', () => {
    const live = { stars: 100, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, galaxySuns: 83.33333333333333, planets: 0, habitable: 0, age: 1000 }
    const id = { name: 'Vorlor', tag: 'LBG-0042' }
    expect(galaxyCardLines(id, 'Standard disc', live, undefined, undefined, 7).halo).toBe('7 members in the outer halo')
    expect(galaxyCardLines(id, 'Standard disc', live, undefined, undefined, 1).halo).toBe('1 member in the outer halo')
    expect(galaxyCardLines(id, 'Standard disc', live).halo).toBeUndefined()
  })
})
