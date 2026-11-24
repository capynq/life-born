import { describe, expect, test } from 'bun:test'
import { fateScale } from '../src/features/fate'
import { FLIGHT_MAX_MS, FLIGHT_MIN_MS, ViewGlide, flightMs, panPathLength, storedNow, zoomPath, zoomPathAt, zoomPathLength, type FlyEnv, type ViewPose } from '../src/render/camera'
import { nearImage } from '../src/render/period'

describe('stored points in an expanding box', () => {
  test('a point stored at t1 resolves to its comoving spot at t2', () => {
    const a1 = 1.4
    const a2 = 2.1
    const x1 = 37.5
    const x2 = storedNow(x1, a1, a2)
    expect(x2 / a2).toBeCloseTo(x1 / a1, 12)
  })

  test('the stretch is the identity when the scale does not change', () => {
    expect(storedNow(12.25, 1.7, 1.7)).toBe(12.25)
  })

  test('stretch then nearest image lands on the image nearest the camera', () => {
    const period = 100
    const a1 = 1
    const a2 = 1.5
    const stored = 40
    const now = nearImage(storedNow(stored, a1, a2), 140, period)
    expect(Math.abs(now - 140)).toBeLessThanOrEqual(period / 2)
    expect((now - storedNow(stored, a1, a2)) % period).toBeCloseTo(0, 9)
  })

  test('a stored point still resolves to its comoving spot after a reload (no history)', () => {
    for (const fate of ['lambda', 'freeze', 'crunch', 'rip'] as const) {
      const e1 = 5
      const e2 = 20
      const x1 = 37.5
      const x2 = storedNow(x1, fateScale(fate, e1), fateScale(fate, e2))
      expect(Number.isFinite(x2)).toBe(true)
      expect(x2 / fateScale(fate, e2)).toBeCloseTo(x1 / fateScale(fate, e1), 9)
    }
  })

  test('the stretch is the identity at equal epoch times for every fate', () => {
    for (const fate of ['lambda', 'freeze', 'crunch', 'rip'] as const) {
      expect(storedNow(12.25, fateScale(fate, 9), fateScale(fate, 9))).toBe(12.25)
    }
  })
})


describe('flight pacing', () => {
  test('duration grows with the path length, the same length always takes the same time, bounded to 1-5 s', () => {
    let last = 0
    for (let S = 0; S <= 30; S += 0.25) {
      const ms = flightMs(S)
      expect(ms).toBeGreaterThanOrEqual(FLIGHT_MIN_MS)
      expect(ms).toBeLessThanOrEqual(FLIGHT_MAX_MS)
      expect(ms).toBeGreaterThanOrEqual(last)
      expect(flightMs(S)).toBe(ms)
      last = ms
    }
    expect(flightMs(0)).toBe(FLIGHT_MIN_MS)
    expect(flightMs(1e6)).toBe(FLIGHT_MAX_MS)
  })

  test('typical moves land in calm, distinct durations', () => {
    const sibling = flightMs(panPathLength(0.7))
    const neighbour = flightMs(zoomPath(400 / 40, 400 / 40, 50 * (400 / 40)).S)
    const acrossGalaxy = flightMs(zoomPath(400 / 625, 400 / 40, 3000).S)
    const stop = flightMs(zoomPathLength(625, 25000))
    expect(sibling).toBeGreaterThanOrEqual(1000)
    expect(sibling).toBeLessThan(neighbour)
    expect(neighbour).toBeLessThan(acrossGalaxy)
    expect(acrossGalaxy).toBeLessThanOrEqual(5000)
    expect(stop).toBeGreaterThan(1000)
  })
})

describe('zoom-and-pan path', () => {
  test('starts at the start view and ends exactly on the goal view', () => {
    const path = zoomPath(10, 0.5, 120)
    const at = { f: 0, w: 0 }
    zoomPathAt(path, 0, at)
    expect(at.f).toBeCloseTo(0, 9)
    expect(at.w).toBeCloseTo(10, 9)
    zoomPathAt(path, path.S, at)
    expect(at.f).toBeCloseTo(1, 9)
    expect(at.w).toBeCloseTo(0.5, 9)
  })

  test('a far target is reached by zooming out first, never more than both ends need', () => {
    const path = zoomPath(0.6, 0.6, 3000)
    const at = { f: 0, w: 0 }
    zoomPathAt(path, path.widest, at)
    expect(at.w).toBeGreaterThan(0.6 * 100)
    expect(at.w).toBeLessThan(3000 * 2)
  })

  test('a hop already on screen barely zooms out', () => {
    const path = zoomPath(10, 10, 3)
    const at = { f: 0, w: 0 }
    zoomPathAt(path, path.widest, at)
    expect(at.w / 10).toBeLessThan(1.1)
  })

  test('extreme spans stay finite', () => {
    const path = zoomPath(0.01, 0.016, 2e5)
    const at = { f: 0, w: 0 }
    for (let k = 0; k <= 20; k++) {
      zoomPathAt(path, (path.S * k) / 20, at)
      expect(Number.isFinite(at.f)).toBe(true)
      expect(Number.isFinite(at.w)).toBe(true)
    }
  })
})

function fly(glide: ViewGlide, from: ViewPose, goal: (t: number) => ViewPose, env: FlyEnv, anchor?: (t: number) => { x: number; y: number }, step = 16): { t: number; pose: ViewPose; goal: ViewPose }[] {
  const out: { t: number; pose: ViewPose; goal: ViewPose }[] = []
  glide.start(from, 0, anchor === undefined ? null : anchor(0))
  for (let t = step; glide.active && t < 10000; t += step) {
    const g = goal(t)
    const pose = glide.step(t, g, env, anchor === undefined ? null : anchor(t))
    if (pose !== null) {
      out.push({ t, pose, goal: g })
    }
  }
  return out
}

describe('ViewGlide flight', () => {
  const env: FlyEnv = { period: 0, viewMin: 267, minZoom: 0.001 }

  test('the target never drifts farther from the centre on its way in, even moving at x64', () => {
    const goal = (t: number): ViewPose => ({ x: 3000 - 0.19 * t, y: 800 - 0.14 * t, zoom: 625 })
    const rows = fly(new ViewGlide(), { x: 0, y: 0, zoom: 625 }, goal, env, (t) => ({ x: -0.19 * t, y: -0.14 * t }))
    let previous = Infinity
    for (const r of rows) {
      const off = Math.hypot((r.goal.x - r.pose.x) * r.pose.zoom, (r.goal.y - r.pose.y) * r.pose.zoom)
      expect(off).toBeLessThanOrEqual(previous + 1)
      previous = off
    }
    expect(previous).toBeLessThan(1e-6)
  })

  test('the duration follows the path length and the flight ends exactly on the goal, then goes idle', () => {
    const glide = new ViewGlide()
    const goal = { x: 5000, y: 300, zoom: 6 }
    const rows = fly(glide, { x: 0, y: 0, zoom: 4 }, () => goal, env)
    const expected = flightMs(zoomPath(267 / 4, 267 / 6, Math.hypot(5000, 300)).S)
    expect(glide.durationMs).toBeCloseTo(expected, 9)
    expect(rows.at(-1)!.pose).toEqual(goal)
    expect(rows.at(-1)!.t).toBeGreaterThanOrEqual(expected)
    expect(glide.active).toBe(false)
    expect(glide.step(1e6, goal, env)).toBeNull()
  })

  test('peak speed along the path is at most 1.6 times the mean', () => {
    const glide = new ViewGlide()
    const goal = { x: 900, y: 0, zoom: 50 }
    const rows = fly(glide, { x: 0, y: 0, zoom: 50 }, () => goal, env, undefined, 4)
    const path = zoomPath(267 / 50, 267 / 50, 900)
    const s = rows.map((r) => {
      const at = { f: 0, w: 0 }
      let lo = 0
      let hi = path.S
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2
        zoomPathAt(path, mid, at)
        if (at.f < r.pose.x / 900) {
          lo = mid
        } else {
          hi = mid
        }
      }
      return { t: r.t, s: lo }
    })
    const mean = path.S / glide.durationMs
    let peak = 0
    for (let i = 1; i < s.length; i++) {
      peak = Math.max(peak, (s[i].s - s[i - 1].s) / (s[i].t - s[i - 1].t))
    }
    expect(peak / mean).toBeLessThanOrEqual(1.6)
  })

  test('a flight cancelled by input stops at once and returns nothing', () => {
    const glide = new ViewGlide()
    glide.start({ x: 0, y: 0, zoom: 4 }, 0)
    glide.step(100, { x: 5000, y: 0, zoom: 4 }, env)
    glide.cancel()
    expect(glide.active).toBe(false)
    expect(glide.step(200, { x: 5000, y: 0, zoom: 4 }, env)).toBeNull()
  })

  test('a re-press mid-flight restarts from the current pose and moves on the very next frame', () => {
    const glide = new ViewGlide()
    const first = { x: 5000, y: 0, zoom: 4 }
    glide.start({ x: 0, y: 0, zoom: 4 }, 0)
    let pose = glide.step(16, first, env)!
    for (let t = 32; t <= 600; t += 16) {
      pose = glide.step(t, first, env)!
    }
    glide.start(pose, 600)
    const second = { x: -3000, y: 900, zoom: 4 }
    const next = glide.step(616, second, env)!
    const fresh = new ViewGlide()
    fresh.start(pose, 600)
    const still = fresh.step(616, second, env)!
    expect(Math.hypot(next.x - pose.x, next.y - pose.y)).toBeGreaterThan(Math.hypot(still.x - pose.x, still.y - pose.y) * 5)
  })

  test('a goal and an anchor that each jump one period mid-flight are followed continuously', () => {
    const period = 1000
    const flyEnv = { period, viewMin: 267, minZoom: 0.01 }
    const glide = new ViewGlide()
    glide.start({ x: 0, y: 0, zoom: 4 }, 0, { x: 0, y: 0 })
    let prev: number | null = null
    let maxStep = 0
    for (let t = 16; glide.active; t += 16) {
      const goal = { x: 400 + (t >= 500 ? period : 0), y: 0, zoom: 4 }
      const anchor = { x: t >= 300 ? -period : 0, y: 0 }
      const p = glide.step(t, goal, flyEnv, anchor)
      if (p !== null) {
        if (prev !== null) {
          maxStep = Math.max(maxStep, Math.abs(p.x - prev))
        }
        prev = p.x
      }
    }
    expect(maxStep).toBeLessThan(period / 10)
  })

  test('a goal first handed in another image of the box is flown to by the short way', () => {
    const period = 1000
    const flyEnv = { period, viewMin: 267, minZoom: 0.01 }
    const glide = new ViewGlide()
    glide.start({ x: 100, y: 0, zoom: 4 }, 0)
    let farthest = 0
    let last = { x: 0, y: 0, zoom: 0 }
    for (let t = 16; glide.active; t += 16) {
      const p = glide.step(t, { x: 100 + 900, y: 0, zoom: 4 }, flyEnv)
      if (p !== null) {
        farthest = Math.max(farthest, Math.abs(p.x - 100))
        last = p
      }
    }
    expect(farthest).toBeLessThan(period / 2)
    expect(last.x).toBeCloseTo(0, 6)
  })

  test('reduced motion lands on the goal at once', () => {
    const glide = new ViewGlide()
    glide.setInstant(true)
    glide.start({ x: 0, y: 0, zoom: 1 }, 0)
    expect(glide.step(10, { x: 5, y: -3, zoom: 2 }, env)).toEqual({ x: 5, y: -3, zoom: 2 })
    expect(glide.active).toBe(false)
  })
})
