import { describe, expect, test } from 'bun:test'
import { LateEras, LATE_RANK, PEAK_HOLD_S, WANING_HOLD_S, DIM_HOLD_S, SIM_MINUTE_S } from '../src/ui/lateEras'
import { ageFactor, ageTint, approach, combineGrade, STAR_DEAD_BAND, STAR_FLOOR } from '../src/render/starlight'
import { LateStory } from '../src/app/lateStory'
import { Kind } from '../src/sim/bodies'
import { ERA_NAMES, eraRank } from '../src/ui/eras'
import type { FeedRecord } from '../src/worker/feed'

function run(points: [number, number][]): { rank: number; changes: { t: number; rank: number }[] } {
  const eras = new LateEras()
  const changes: { t: number; rank: number }[] = []
  for (const [t, rate] of points) {
    const change = eras.observe(t, rate)
    if (change !== null) {
      changes.push({ t, rank: change.rank })
    }
  }
  return { rank: eras.currentRank, changes }
}

describe('late eras', () => {
  test('a rising birth rate never enters peak, however long it keeps rising', () => {
    const points: [number, number][] = []
    for (let k = 0; k < 400; k++) {
      points.push([k * 10, 1 + k * 0.05])
    }
    expect(run(points).rank).toBe(0)
  })

  test('Peak waits for the curve to flatten at 85% of its peak for the hold', () => {
    const points: [number, number][] = [[0, 1], [100, 2], [200, 3]]
    for (let t = 300; t <= 300 + PEAK_HOLD_S + 60; t += 10) {
      points.push([t, 3])
    }
    const result = run(points)
    expect(result.changes[0]).toEqual({ t: 200 + PEAK_HOLD_S, rank: LATE_RANK.peak })
  })

  test('Waning needs the rate below half the peak for the full hold, and a recovery resets it', () => {
    const base = 1000
    const points: [number, number][] = [[0, 10], [base, 10]]
    for (let t = base + 10; t < base + WANING_HOLD_S - 10; t += 10) {
      points.push([t, 3])
    }
    points.push([base + WANING_HOLD_S - 5, 9])
    for (let t = base + WANING_HOLD_S; t < base + 3 * WANING_HOLD_S; t += 10) {
      points.push([t, 3])
    }
    const result = run(points)
    expect(result.changes.some((c) => c.rank === LATE_RANK.waning)).toBe(true)
    expect(result.changes.find((c) => c.rank === LATE_RANK.waning)?.t).toBeGreaterThanOrEqual(base + 2 * WANING_HOLD_S - 10)
  })

  test('The long dim needs the rate below a tenth of the peak for ten sim-minutes', () => {
    const points: [number, number][] = [[0, 10], [100, 10]]
    for (let t = 110; t <= 100 + DIM_HOLD_S + 60; t += 10) {
      points.push([t, 0.5])
    }
    const result = run(points)
    expect(result.rank).toBe(LATE_RANK.dim)
    const dim = result.changes.find((c) => c.rank === LATE_RANK.dim)
    expect(dim?.t).toBeGreaterThanOrEqual(100 + DIM_HOLD_S - 10)
    expect(result.changes.every((c, i, all) => i === 0 || c.rank > all[i - 1].rank)).toBe(true)
  })

  test('eras only advance, and a skipped era is reported at its own rank', () => {
    const result = run([[0, 10], [10, 10], [20, 0.1], [20 + DIM_HOLD_S + 60, 0.1]])
    expect(result.changes.map((c) => c.rank)).toEqual([LATE_RANK.dim])
    expect(result.rank).toBe(LATE_RANK.dim)
  })

  test('the late names sit after worlds, and the base rank stays monotone', () => {
    expect(ERA_NAMES[LATE_RANK.peak]).toBe('Era · peak star birth')
    expect(ERA_NAMES[LATE_RANK.waning]).toBe('Era · star birth waning')
    expect(ERA_NAMES[LATE_RANK.dim]).toBe('Era · the long dim')
    expect(eraRank({ starCount: 1, galaxyCount: 0, habitableCount: 1 })).toBe(3)
    expect(SIM_MINUTE_S).toBe(60)
  })
})

describe('starlight dimming', () => {
  test('the factor is exactly 1 near a full peak, so early frames are untouched', () => {
    expect(ageFactor(1)).toBe(1)
    expect(ageFactor(STAR_DEAD_BAND)).toBe(1)
    expect(ageTint(1)).toBeNull()
  })

  test('the factor follows 0.65 + 0.35 sqrt(r), never below the floor', () => {
    expect(ageFactor(0)).toBeCloseTo(STAR_FLOOR, 12)
    expect(ageFactor(0.25)).toBeCloseTo(0.65 + 0.35 * 0.5, 12)
    expect(ageFactor(0.5)).toBeGreaterThan(ageFactor(0.25))
    expect(ageFactor(-1)).toBeCloseTo(STAR_FLOOR, 12)
  })

  test('the tint is warmer than neutral: red up a little, blue down', () => {
    const tint = ageTint(0.7)
    expect(tint).not.toBeNull()
    const [r, g, b] = tint ?? [0, 0, 0]
    expect(r).toBeGreaterThan(g)
    expect(b).toBeLessThan(g)
    expect(Math.max(r, g, b)).toBeLessThanOrEqual(1)
  })

  test('approach eases toward the target and never overshoots', () => {
    const next = approach(1, 0.65, 10, 100)
    expect(next).toBeLessThan(1)
    expect(next).toBeGreaterThan(0.65)
    expect(approach(1, 0.65, 0, 100)).toBe(1)
  })

  test('the finale grade and the starlight take the darker value per channel, never stacked', () => {
    const grade = combineGrade({ glow: 2, mult: [0.5, 0.9, 1] }, [0.8, 0.7, 0.6])
    expect(grade).toEqual({ glow: 2, mult: [0.5, 0.7, 0.6] })
    expect(combineGrade(null, null)).toBeNull()
    expect(combineGrade(null, [0.7, 0.7, 0.7])).toEqual({ glow: 1, mult: [0.7, 0.7, 0.7] })
    expect(combineGrade({ glow: 1.5, mult: null }, [0.7, 0.7, 0.7])).toEqual({ glow: 1.5, mult: [0.7, 0.7, 0.7] })
  })
})

interface FakeFrame {
  time: number
  count: number
  kind: Uint8Array
  age: Float32Array
  mass: Float32Array
}

function fakeFrame(time: number, stars: { age: number }[]): FakeFrame {
  const count = stars.length
  const kind = new Uint8Array(count)
  const age = new Float32Array(count)
  const mass = new Float32Array(count)
  stars.forEach((s, i) => {
    kind[i] = Kind.Star
    age[i] = s.age
    mass[i] = 1
  })
  return { time, count, kind, age, mass }
}

function born(n: number): FeedRecord[] {
  return Array.from({ length: n }, (_, i) => ({ type: 'starBorn', time: 0, subjectId: i, otherId: -1, x: 0, y: 0, value: 1 }) as FeedRecord)
}

describe('late story triggers', () => {
  test('no half-dead news exists: deaths past half the births log and toast nothing (LB-47)', () => {
    const logged: string[] = []
    const toasted: string[] = []
    const story = new LateStory({
      log: { push: (d) => logged.push(d.pin ?? '') },
      toasts: { push: (m) => toasted.push(...m.map((x) => x.key)), log: () => undefined, hint: () => undefined },
      cards: { request: () => undefined },
    })
    const habitable = 1
    const stars = [{ age: 1 }]
    story.observe({ frame: fakeFrame(10, stars) as never, births: born(300), habitable, at: 0, held: false })
    const died: FeedRecord[] = Array.from({ length: 150 }, () => ({ type: 'starDied', time: 0, subjectId: 1, otherId: -1, x: 0, y: 0, value: 1 }) as FeedRecord)
    story.observe({ frame: fakeFrame(20, stars) as never, births: died, habitable, at: 1, held: false })
    story.observe({ frame: fakeFrame(30, stars) as never, births: [], habitable, at: 2, held: false })
    expect(logged).toEqual([])
    expect(toasted).toEqual([])
    expect(story.exportState()).not.toHaveProperty('halfDeadSaid')
  })

  test('nothing is announced before the worlds era, and a finale holds the state still', () => {
    const logged: string[] = []
    const story = new LateStory({
      log: { push: (d) => logged.push(d.pin ?? '') },
      toasts: { push: () => undefined, log: () => undefined, hint: () => undefined },
      cards: { request: () => undefined },
    })
    story.observe({ frame: fakeFrame(10, [{ age: 1 }]) as never, births: born(400), habitable: 0, at: 0, held: false })
    story.observe({ frame: fakeFrame(20, [{ age: 1 }]) as never, births: [], habitable: 1, at: 1, held: true })
    expect(logged.length).toBe(0)
    expect(story.rank).toBe(0)
  })
})
