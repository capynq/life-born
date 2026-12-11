import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { APPEAR_MS, GalaxyBorders } from '../src/render/galaxyBorders'
import { C } from '../src/render/palette'
import { imagedGalaxies, nearImage } from '../src/render/period'
import type { FrameBodies } from '../src/galaxies/membership'
import { Kind } from '../src/sim/bodies'
import type { Galaxy } from '../src/galaxies/tracker'

const PERIOD = 1000
const LINK = 10
const STEP_MS = 20
const SCREEN_TOL_PX = 2

interface Star {
  x: number
  y: number
  id: number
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

function galaxyOf(uid: number, stars: Star[], cx: number, cy: number): Galaxy {
  return { uid, established: true, members: new Set(stars.map((s) => s.id)), count: stars.length, cx, cy, radius: 60 } as unknown as Galaxy
}

function viewAt(stars: Star[], camX: number, camY: number): FrameBodies {
  return {
    count: stars.length,
    kind: Uint8Array.from(stars, () => Kind.Star),
    x: Float64Array.from(stars, (s) => nearImage(s.x, camX, PERIOD)),
    y: Float64Array.from(stars, (s) => nearImage(s.y, camY, PERIOD)),
    id: Uint32Array.from(stars, (s) => s.id),
    mass: Float64Array.from(stars, () => 1),
  }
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

function step(borders: GalaxyBorders, camera: Camera, stars: Star[], galaxy: Galaxy, t: number, fb: Framebuffer | null, highlight: number | null = null): void {
  borders.clockMs = () => t
  const galaxies = imagedGalaxies([galaxy], camera.x, camera.y, PERIOD)
  borders.update(viewAt(stars, camera.x, camera.y), galaxies, LINK, t, highlight, PERIOD)
  if (fb !== null) {
    fb.clear(C.void)
    borders.draw(fb, camera, 1)
  }
}

function boxOf(borders: GalaxyBorders): number[] {
  const s = borders.lastStats()[0]
  return [s.minXPx, s.minYPx, s.maxXPx, s.maxYPx]
}

function settleAt(borders: GalaxyBorders, camera: Camera, stars: Star[], galaxy: Galaxy, fromMs: number, durationMs: number): number {
  let t = fromMs
  while (t <= fromMs + durationMs) {
    step(borders, camera, stars, galaxy, t, null)
    t += STEP_MS
  }
  return t - STEP_MS
}

describe('outline birth and wrap', () => {
  test('a newly established outline starts at its own contour and fades in (no point travels more than about 2 px on its first frames)', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const stars = ringOf(300, 0, 24, 40, 1)
    const galaxy = galaxyOf(1, stars, 300, 0)

    const settled = new GalaxyBorders()
    settled.statsEnabled = true
    settleAt(settled, camera, stars, galaxy, 0, 1500)
    settled.draw(new Framebuffer(800, 600), camera, 1)
    const finalBox = boxOf(settled)

    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    const fb = new Framebuffer(800, 600)
    let born: number | null = null
    const frames: { t: number; box: number[]; lit: number }[] = []
    for (let t = 0; t <= 1500; t += STEP_MS) {
      step(borders, camera, stars, galaxy, t, fb, galaxy.uid)
      if (borders.lastStats().length === 0) {
        continue
      }
      if (born === null) {
        born = t
      }
      frames.push({ t, box: boxOf(borders), lit: countIndex(fb, C.cyan) })
    }
    expect(born).not.toBeNull()
    const start = frames[0]
    for (const f of frames) {
      if (f.t - (born ?? 0) <= APPEAR_MS) {
        for (let k = 0; k < 4; k++) {
          expect(Math.abs(f.box[k] - start.box[k])).toBeLessThanOrEqual(SCREEN_TOL_PX)
        }
      }
    }
    for (let k = 0; k < 4; k++) {
      expect(Math.abs(start.box[k] - finalBox[k])).toBeLessThanOrEqual(SCREEN_TOL_PX)
    }

    expect(start.lit).toBe(0)
    const at = (ms: number) => frames.find((f) => f.t >= (born ?? 0) + ms) ?? frames[frames.length - 1]
    expect(at(APPEAR_MS / 2).lit).toBeGreaterThan(0)
    expect(at(APPEAR_MS).lit).toBeGreaterThan(at(APPEAR_MS / 2).lit)
  })

  test('a plus or minus L shift of the galaxy world position (camera wrap) does not move the outline on screen', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const stars = ringOf(300, 0, 24, 40, 1)
    const galaxy = galaxyOf(1, stars, 300, 0)
    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    const end = settleAt(borders, camera, stars, galaxy, 0, 1500)
    borders.draw(new Framebuffer(800, 600), camera, 1)
    const before = boxOf(borders)

    camera.x = -PERIOD
    let t = end + STEP_MS
    for (let k = 0; k < 10; k++) {
      step(borders, camera, stars, galaxy, t, null)
      t += STEP_MS
    }
    borders.draw(new Framebuffer(800, 600), camera, 1)
    expect(borders.lastStats()[0].contours).toBe(1)
    const after = boxOf(borders)
    for (let k = 0; k < 4; k++) {
      expect(Math.abs(after[k] - before[k])).toBeLessThanOrEqual(0.5)
    }
  })

  test('the ease still smooths a real change in shape', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 2
    const tight = ringOf(300, 0, 24, 10, 1)
    const wide = ringOf(300, 0, 24, 40, 1)
    const tightGalaxy = galaxyOf(1, tight, 300, 0)
    const wideGalaxy = galaxyOf(1, wide, 300, 0)

    const target = new GalaxyBorders()
    target.statsEnabled = true
    settleAt(target, camera, wide, wideGalaxy, 0, 3000)
    target.draw(new Framebuffer(800, 600), camera, 1)
    const finalRadius = target.lastStats()[0].radiusPx

    const borders = new GalaxyBorders()
    borders.statsEnabled = true
    let end = settleAt(borders, camera, tight, tightGalaxy, 0, 1500)
    camera.x = -PERIOD
    end = settleAt(borders, camera, tight, imagedGalaxies([tightGalaxy], camera.x, camera.y, PERIOD)[0], end + STEP_MS, 200)
    borders.draw(new Framebuffer(800, 600), camera, 1)
    const beforeRadius = borders.lastStats()[0].radiusPx

    step(borders, camera, wide, wideGalaxy, end + STEP_MS, null)
    borders.draw(new Framebuffer(800, 600), camera, 1)
    const afterOne = borders.lastStats()[0].radiusPx
    expect(afterOne).toBeGreaterThan(beforeRadius)
    expect((afterOne - beforeRadius) / (finalRadius - beforeRadius)).toBeLessThan(0.1)

    settleAt(borders, camera, wide, wideGalaxy, end + 2 * STEP_MS, 4000)
    borders.draw(new Framebuffer(800, 600), camera, 1)
    const settled = borders.lastStats()[0].radiusPx
    expect(Math.abs(settled - finalRadius) / finalRadius).toBeLessThan(0.02)
  })
})

const SIM_FRAME_MS = 1000
const JITTER_MAX_PX = 4
const REACH_FPS = 60
const REACH_FRAMES = 2 * REACH_FPS

function frameOf(borders: GalaxyBorders, camera: Camera, all: Star[], members: Star[], simMs: number, realMs: number): void {
  const galaxy = galaxyOf(1, members, 0, 0)
  borders.clockMs = () => realMs
  borders.update(viewAt(all, camera.x, camera.y), imagedGalaxies([galaxy], camera.x, camera.y, PERIOD), LINK, simMs, null, PERIOD)
}

function radiusOf(borders: GalaxyBorders, camera: Camera): number {
  borders.draw(new Framebuffer(800, 600), camera, 1)
  return borders.lastStats()[0].radiusPx
}

describe('outline easing under membership jitter', () => {
  for (const fps of [60, 120]) {
    test(`the outline radius moves at most N px per frame under membership jitter at ${fps} fps, yet reaches a real new size within 2 s`, () => {
      const camera = new Camera()
      camera.setView(800, 600)
      camera.zoom = 1
      const core = ringOf(0, 0, 40, 300, 1)
      const outer = ringOf(0, 0, 12, 450, 1000)
      const all = [...core, ...outer]
      const borders = new GalaxyBorders()
      borders.statsEnabled = true
      const frameMs = 1000 / fps
      let prev: number[] | null = null
      let worst = 0
      for (let f = 0; f < 3 * fps; f++) {
        const members = f % 2 === 0 ? [...core, ...outer.slice(0, 6)] : [...core, ...outer.slice(6)]
        frameOf(borders, camera, all, members, f * SIM_FRAME_MS, f * frameMs)
        borders.draw(new Framebuffer(800, 600), camera, 1)
        const s = borders.lastStats()[0]
        if (s === undefined) {
          expect(f).toBeLessThan(fps)
          prev = null
          continue
        }
        const radius = s.radiusPx
        if (prev !== null && f >= fps) {
          worst = Math.max(worst, Math.abs(radius - prev[0]))
        }
        prev = [radius]
      }
      expect(worst).toBeLessThanOrEqual(JITTER_MAX_PX)
    })
  }

  test('a real change in shape reaches 90% of its new size within 2 s of wall time', () => {
    const camera = new Camera()
    camera.setView(800, 600)
    camera.zoom = 1
    const small = ringOf(0, 0, 40, 150, 1)
    const big = ringOf(0, 0, 40, 300, 1)
    const frameMs = 1000 / REACH_FPS
    const reference = new GalaxyBorders()
    reference.statsEnabled = true
    for (let f = 0; f < 4 * REACH_FPS; f++) {
      frameOf(reference, camera, big, big, f * SIM_FRAME_MS, f * frameMs)
    }
    const finalRadius = radiusOf(reference, camera)

    const grown = new GalaxyBorders()
    grown.statsEnabled = true
    let f = 0
    for (; f < 2 * REACH_FPS; f++) {
      frameOf(grown, camera, small, small, f * SIM_FRAME_MS, f * frameMs)
    }
    const beforeRadius = radiusOf(grown, camera)
    for (let k = 0; k < REACH_FRAMES; k++, f++) {
      frameOf(grown, camera, big, big, f * SIM_FRAME_MS, f * frameMs)
    }
    const afterRadius = radiusOf(grown, camera)
    expect((afterRadius - beforeRadius) / (finalRadius - beforeRadius)).toBeGreaterThanOrEqual(0.9)
  })
})
