import { describe, expect, test } from 'bun:test'
import {
  FORECAST,
  HORIZON_S,
  forecastBodies,
  forecastEncounters,
  resolvePath,
  type ForecastBody,
  type ForecastFrame,
  type ForecastParams,
} from '../src/galaxies/forecast'

const G = 3.3

function body(uid: number, x: number, y: number, mass: number, extra: Partial<ForecastBody> = {}): ForecastBody {
  return { uid, x, y, vx: 0, vy: 0, mass, rt: 0, r50: 10, ...extra }
}

function still(time = 100): ForecastFrame {
  return { time, period: 0, scale: 1, G, softening: 1e-3 }
}

function params(extra: Partial<ForecastParams> = {}): ForecastParams {
  return { ...FORECAST, horizon: 600, drag: 0, meet: 1, capture: Infinity, ...extra }
}

/* radial fall from rest: t(r) = sqrt(r0^3 / 2GM) (sqrt(x (1 - x)) + acos(sqrt x)), x = r / r0 */
function fallTime(r0: number, r: number, gm: number): number {
  const x = r / r0
  return Math.sqrt((r0 * r0 * r0) / (2 * gm)) * (Math.sqrt(x * (1 - x)) + Math.acos(Math.sqrt(x)))
}

function mulberry32(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function crowd(n: number, seed: number, period: number): ForecastBody[] {
  const rand = mulberry32(seed)
  return Array.from({ length: n }, (_, i) =>
    body(i + 1, (rand() - 0.5) * period, (rand() - 0.5) * period, 300 + 6000 * rand(), {
      vx: (rand() - 0.5) * 6,
      vy: (rand() - 0.5) * 6,
      rt: 150 + 250 * rand(),
      r50: 20 + 40 * rand(),
    }),
  )
}

const H = 3e-4

function expanding(time: number, period: number, h = H): ForecastFrame {
  return {
    time,
    period,
    scale: Math.exp(h * time),
    scaleAt: (t) => Math.exp(h * t),
    hubbleAt: () => h,
    G,
  }
}

describe('galaxy encounter forecasts', () => {
  test('two point masses fall together on the analytic clock', () => {
    const r0 = 600
    const mass = 2000
    const bodies = [body(1, 0, 0, mass), body(2, r0, 0, mass)]
    const meetAt = 20
    const f = forecastEncounters(bodies, still(), -1, params({ step: 0.25 }))
    const analytic = fallTime(r0, meetAt, G * 2 * mass)
    expect(f.encounters).toHaveLength(1)
    expect(f.encounters[0].a).toBe(1)
    expect(f.encounters[0].b).toBe(2)
    expect(Math.abs(f.encounters[0].seconds - analytic) / analytic).toBeLessThan(0.01)
  })

  test('the Hubble flow carries an unbound pair apart', () => {
    const bodies = [body(1, 0, 0, 150), body(2, 500, 0, 150)]
    const alone = forecastEncounters(bodies, still(0), 1, params())
    expect(alone.encounters).toHaveLength(1)
    const flow = forecastEncounters(bodies, expanding(0, 0, 0.01), 2, params())
    expect(flow.encounters).toHaveLength(0)
    const last = flow.path.length - 2
    const stretched = (flow.path[last] - 0) * Math.exp(0.01 * 600)
    expect(stretched).toBeGreaterThan(500)
  })

  test('a fast pass-through does not meet, a slow fall does', () => {
    const run = params({ capture: 2, step: 0.5 })
    const frame = { ...still(), softening: 20 }
    const pass = (speed: number) => forecastEncounters([body(1, -300, 0, 1000, { vx: speed, r50: 50 }), body(2, 300, 60, 1000, { vx: -speed, r50: 50 })], frame, 1, run)
    expect(pass(15).encounters).toHaveLength(0)
    const slow = pass(2)
    expect(slow.encounters).toHaveLength(1)
    expect(slow.encounters[0].already).toBe(false)
    expect(slow.encounters[0].seconds).toBeGreaterThan(30)
    expect(slow.encounters[0].seconds).toBeLessThan(300)
  })

  test('a pair already overlapping meets now', () => {
    const f = forecastEncounters([body(1, 0, 0, 1000), body(2, 5, 0, 1000)], still(), 1, params())
    expect(f.encounters[0].seconds).toBe(0)
    expect(f.encounters[0].already).toBe(true)
  })

  test('a pair meets across the seam by the nearest image', () => {
    const period = 1000
    const bodies = [body(1, 480, 0, 50, { vx: 2 }), body(2, -480, 0, 50, { vx: -2 })]
    const boxed = forecastEncounters(bodies, { ...still(), period }, 1, params())
    expect(boxed.encounters).toHaveLength(1)
    expect(boxed.encounters[0].seconds).toBeLessThan(10)
    expect(boxed.path[boxed.path.length - 2]).toBeGreaterThan(480)
    const open = forecastEncounters(bodies, still(), 1, params())
    expect(open.encounters).toHaveLength(0)
  })

  test('a lone galaxy coasts as peculiar motion decays, in the frame’s comoving units', () => {
    const h = 2e-3
    const u = 3
    const f = forecastEncounters([body(7, 0, 0, 100, { vx: u })], expanding(0, 0, h), 7, params({ step: 1 }))
    const T = 600
    const comoving = (u * (1 - Math.exp(-2 * h * T))) / (2 * h)
    expect(f.path.length).toBe(2 * (T + 1))
    expect(Math.abs(f.path[f.path.length - 2] - comoving) / comoving).toBeLessThan(1e-3)
  })

  test('stored path points resolve by the stretch, then the nearest image, in one piece', () => {
    const out = resolvePath([490, 5, 510, 5], 1, 2, 2000, -1000, 0)
    expect(Array.from(out)).toEqual([-1020, 10, -980, 10])
    const same = resolvePath([490, 5, 510, 5], 1, 1, 1000, 480, 0)
    expect(Array.from(same)).toEqual([490, 5, 510, 5])
  })

  test('each halo weighs the galaxy nearest its anchor, and the body sits at their mass centre', () => {
    const galaxies = [
      { uid: 1, cx: 0, cy: 0, vx: 0, vy: 0, stellarMass: 100, count: 50, radius: 20 },
      { uid: 2, cx: 30, cy: 0, vx: 0, vy: 0, stellarMass: 40, count: 12, radius: 8 },
      { uid: 3, cx: 990, cy: 0, vx: 0, vy: 0, stellarMass: 70, count: 30, radius: 15 },
    ]
    const halos = [
      { uid: 9, x: 10, y: 0, mass: 5000, rt: 300 },
      { uid: 8, x: -990, y: 0, mass: 3000, rt: 100 },
      { uid: 7, x: 500, y: 400, mass: 3000, rt: 100 },
    ]
    const bodies = forecastBodies(galaxies, halos, 2000)
    expect(bodies.map((b) => [b.uid, b.mass, b.rt])).toEqual([
      [1, 5100, 300],
      [2, 40, 0],
      [3, 3070, 100],
    ])
    expect(bodies[0].x).toBeCloseTo((5000 * 10) / 5100, 9)
    expect(bodies[2].x).toBeCloseTo(990 + (3000 * 20) / 3070, 9)
    const few = forecastBodies(galaxies, halos, 2000, 2, 2)
    expect(few.map((b) => b.uid)).toEqual([1, 2])
  })

  test('the same frame gives the same forecast', () => {
    const period = 5091 * 1.5
    const frame = expanding(900, period)
    const first = forecastEncounters(crowd(24, 3, period), frame, 5)
    const second = forecastEncounters(crowd(24, 3, period), frame, 5)
    expect(second.encounters).toEqual(first.encounters)
    expect(Array.from(second.path)).toEqual(Array.from(first.path))
  })

  test('24 galaxies cost under a millisecond a tracker run', () => {
    const period = 5091 * 2.5
    const bodies = Array.from({ length: 24 }, (_, i) =>
      body(i + 1, (i % 6) * 2000 - 5000, Math.floor(i / 6) * 3000 - 4500, 4000 + 300 * i, {
        vx: Math.cos(i),
        vy: Math.sin(2 * i),
        rt: 250 + 5 * i,
        r50: 150 + 3 * i,
      }),
    )
    const frame = expanding(1200, period)
    const run = { ...FORECAST, horizon: Math.max(HORIZON_S, FORECAST.horizon) }
    expect(forecastEncounters(bodies, frame, 5, run).encounters.length).toBeLessThan(4)
    for (let i = 0; i < 40; i++) {
      forecastEncounters(bodies, frame, 5, run)
    }
    const ms: number[] = []
    for (let i = 0; i < 101; i++) {
      const t0 = performance.now()
      forecastEncounters(bodies, frame, 5, run)
      ms.push(performance.now() - t0)
    }
    ms.sort((a, b) => a - b)
    expect(ms[50]).toBeLessThan(1)
  })
})
