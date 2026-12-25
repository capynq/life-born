import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Camera, MAX_PX_PER_WORLD_CSS, SYSTEM_FADE_FROM_PX, SYSTEM_FADE_TO_PX, SYSTEM_WORLD_SPAN, systemViewAlpha } from '../src/render/camera'
import { focusDimFor, otherStarDim } from '../src/render/scene'
import { DRAW_SCALE, R_IN, WORLD_PER_X, drawnOffsetInto, drawnOrbitRadius, generateSystem, minOrbitGapWorld, orbitOffset, systemOfStar, systemReachWorld, SYSTEM_REACH_BOUND_WORLD } from '../src/systems'

const SEED = 1
const STRIP_FACTOR = 0.3
const SAMPLE_IDS = 1200

function outermostXs(): number[] {
  const xs: number[] = []
  for (let id = 1; id <= SAMPLE_IDS; id++) {
    const spec = systemOfStar(SEED, id)
    const last = spec.planets[spec.planets.length - 1]
    if (last !== undefined) {
      xs.push(last.x)
    }
  }
  return xs.sort((a, b) => a - b)
}

function percentileOf(sorted: readonly number[], q: number): number {
  return sorted[Math.floor(q * (sorted.length - 1))]
}

describe('drawn mapping', () => {
  test('the draw scale is a quarter and the drawn radius is draw_scale times the display radius', () => {
    expect(DRAW_SCALE).toBe(0.25)
    for (const x of [0, 0.03, 0.5, 2, 9, 25]) {
      expect(drawnOrbitRadius(x)).toBeCloseTo(DRAW_SCALE * (R_IN + Math.sqrt(x)), 12)
    }
  })

  test('the drawn radius is monotonic in x', () => {
    let previous = -1
    for (let x = 0; x <= 30; x += 0.05) {
      const r = drawnOrbitRadius(x)
      expect(r).toBeGreaterThan(previous)
      previous = r
    }
  })

  test('the median outermost drawn orbit is 1 to 1.5 times its equal-mass strip distance', () => {
    const xs = outermostXs()
    const x = percentileOf(xs, 0.5)
    const ratio = drawnOrbitRadius(x) / (STRIP_FACTOR * x)
    expect(ratio).toBeGreaterThanOrEqual(1)
    expect(ratio).toBeLessThanOrEqual(1.5)
  })

  test('the ratio falls with the outermost orbit, so the p10 system is drawn well outside its strip zone', () => {
    const xs = outermostXs()
    const ratioAt = (q: number) => {
      const x = percentileOf(xs, q)
      return drawnOrbitRadius(x) / (STRIP_FACTOR * x)
    }
    expect(ratioAt(0.1)).toBeGreaterThan(ratioAt(0.5))
    expect(ratioAt(0.5)).toBeGreaterThan(ratioAt(0.9))
    expect(ratioAt(0.1)).toBeGreaterThanOrEqual(2)
  })

  test('the system reach stays inside the scaled bound', () => {
    expect(SYSTEM_REACH_BOUND_WORLD).toBe(16 * DRAW_SCALE)
    for (let id = 1; id <= 400; id++) {
      expect(systemReachWorld(systemOfStar(SEED, id))).toBeLessThanOrEqual(SYSTEM_REACH_BOUND_WORLD)
    }
  })

  test('a drawn offset keeps the orbit angle and sets its length to the drawn radius of the true radius', () => {
    const spec = generateSystem(77)
    for (const p of spec.planets) {
      const raw = orbitOffset(p.x, p.e, p.omega, p.m0, p.period, 11)
      const out = drawnOffsetInto({ dx: 0, dy: 0 }, p.x, p.e, p.omega, p.m0, p.period, 11)
      const rawLen = Math.hypot(raw.dx, raw.dy)
      expect(Math.hypot(out.dx, out.dy)).toBeCloseTo(drawnOrbitRadius(rawLen / WORLD_PER_X), 9)
      expect(Math.atan2(out.dy, out.dx)).toBeCloseTo(Math.atan2(raw.dy, raw.dx), 9)
    }
  })
})

describe('camera scaling', () => {
  test('max zoom is 1200 css px per world at the 3x art scale, four times the old 300', () => {
    const cam = new Camera()
    expect(MAX_PX_PER_WORLD_CSS).toBe(1200)
    expect(cam.maxZoom * ART_SCALE).toBe(MAX_PX_PER_WORLD_CSS)
    expect(cam.maxZoom).toBe(400)
  })

  test('the system fade thresholds are 48 and 160 css px per unit, the old 12 and 40 divided by the draw scale', () => {
    expect(SYSTEM_FADE_FROM_PX).toBe(48)
    expect(SYSTEM_FADE_TO_PX).toBe(160)
    expect(systemViewAlpha(48)).toBe(0)
    expect(systemViewAlpha(160)).toBe(1)
    expect(systemViewAlpha(104)).toBeCloseTo(0.5, 12)
  })

  test('the system view span is one drawn unit, so the system view zoom is the old one divided by the draw scale', () => {
    const cam = new Camera()
    cam.setView(400, 300)
    const oldZoom = 300 / 2 / 4
    expect(SYSTEM_WORLD_SPAN).toBe(DRAW_SCALE * 4)
    expect(cam.systemViewZoom()).toBeCloseTo(oldZoom / DRAW_SCALE, 9)
    expect(cam.systemViewZoom() * DRAW_SCALE).toBeCloseTo(oldZoom, 9)
  })

  test('at the deepest zoom a drawn orbit has the same pixel size as the old drawn orbit at the old deepest zoom', () => {
    const x = 0.7
    const oldPx = (R_IN + Math.sqrt(x)) * (MAX_PX_PER_WORLD_CSS * DRAW_SCALE / ART_SCALE)
    const newPx = drawnOrbitRadius(x) * new Camera().maxZoom
    expect(newPx).toBeCloseTo(oldPx, 9)
  })

  test('the system view alpha at the system view zoom is 1, as before', () => {
    const cam = new Camera()
    cam.setView(400, 300)
    expect(systemViewAlpha(cam.systemViewZoom() * ART_SCALE)).toBe(1)
  })
})

describe('focus dim', () => {
  test('with no selection every system and star is at full strength', () => {
    expect(focusDimFor(1, undefined)).toBe(1)
    expect(focusDimFor(42, undefined)).toBe(1)
    expect(otherStarDim(0)).toBe(1)
  })

  test('with a focus, the focused system stays at full and every other one is dimmed to about 35 percent', () => {
    expect(focusDimFor(7, 7)).toBe(1)
    expect(focusDimFor(8, 7)).toBeCloseTo(0.35, 12)
  })

  test('other stars dim in step with system view alpha and are untouched when the view is far out', () => {
    expect(otherStarDim(0)).toBe(1)
    expect(otherStarDim(1)).toBeCloseTo(0.35, 12)
    expect(otherStarDim(0.5)).toBeGreaterThan(otherStarDim(1))
    expect(otherStarDim(0.5)).toBeLessThan(1)
  })
})

describe('per-system dive framing', () => {
  const FRAME_VIEW_W = 400
  const FRAME_VIEW_H = 300
  const frameCamera = () => {
    const cam = new Camera()
    cam.setView(FRAME_VIEW_W, FRAME_VIEW_H)
    return cam
  }

  test('the outermost drawn orbit is framed at 38 percent of the smaller view side', () => {
    const cam = frameCamera()
    let framed = 0
    for (let id = 1; id <= 300; id++) {
      const spec = systemOfStar(SEED, id)
      if (spec.planets.length === 0) continue
      const zoom = cam.systemFrameZoom(spec)
      const reach = systemReachWorld(spec)
      const gapZoom = 2 / minOrbitGapWorld(spec)
      expect(zoom).toBeGreaterThanOrEqual(Math.min(cam.maxZoom, (0.38 * 300) / reach) - 1e-9)
      if (zoom > gapZoom + 1e-9 && zoom < cam.maxZoom - 1e-9) {
        expect(zoom * reach).toBeCloseTo(0.38 * 300, 9)
        framed++
      }
    }
    expect(framed).toBeGreaterThan(0)
  })

  test('the smallest adjacent orbit gap is raised to at least 2 art px at the framing zoom', () => {
    const cam = frameCamera()
    for (let id = 1; id <= 1200; id++) {
      const spec = systemOfStar(SEED, id)
      const gap = minOrbitGapWorld(spec)
      if (!Number.isFinite(gap) || spec.planets.some((p) => p.wide === true)) continue
      const zoom = cam.systemFrameZoom(spec)
      expect(zoom === cam.maxZoom || zoom * gap >= 2 - 1e-9).toBe(true)
    }
  })

  test('the framing zoom is capped at the max zoom when the gap would need more', () => {
    const cam = frameCamera()
    const base = systemOfStar(SEED, 1)
    const p = base.planets[0]
    const tight = {
      designation: 'tight',
      belts: [],
      planets: [
        { ...p, x: 0.5, index: 0 },
        { ...p, x: 0.5 + 1e-9, index: 1 },
      ],
    }
    expect(cam.systemFrameZoom(tight)).toBe(cam.maxZoom)
  })

  test('a star without planets keeps the old system view zoom', () => {
    const cam = frameCamera()
    expect(cam.systemFrameZoom({ designation: '', planets: [], belts: [] })).toBe(cam.systemViewZoom())
  })
})
