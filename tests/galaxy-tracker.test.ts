import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import { GalaxyTracker, overlapMatrix, type GalaxyEvent } from '../src/galaxies/tracker'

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

function sourceOf(n: number): GalaxySource {
  return {
    count: n,
    id: Array.from({ length: n }, (_, i) => i),
    kind: new Array(n).fill(Kind.Star),
    x: Array.from({ length: n }, (_, i) => (i % 17) * 3),
    y: Array.from({ length: n }, (_, i) => Math.floor(i / 17) * 3),
    vx: new Array(n).fill(0),
    vy: new Array(n).fill(0),
    mass: new Array(n).fill(1),
    age: new Array(n).fill(1),
  }
}

const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, k) => a + k)

interface Driver {
  tracker: GalaxyTracker
  step(groups: number[][], runs?: number): GalaxyEvent[]
  clock: number
  time: number
}

function driver(seed = 7, source: GalaxySource = sourceOf(340)): Driver {
  const tracker = new GalaxyTracker(seed)
  const d: Driver = {
    tracker,
    clock: 0,
    time: 0,
    step(groups, runs = 1) {
      const out: GalaxyEvent[] = []
      for (let k = 0; k < runs; k++) {
        d.time += 1
        d.clock += 2000
        ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
        out.push(...(tracker.observe(source, d.time, d.clock) ?? []))
      }
      return out
    },
  }
  return d
}

describe('overlap matrix', () => {
  test('matches a naive per-pair count on random disjoint clusterings', () => {
    const rand = mulberry32(3)
    for (let trial = 0; trial < 20; trial++) {
      const ids = Array.from({ length: 300 }, (_, i) => i)
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[ids[i], ids[j]] = [ids[j], ids[i]]
      }
      const previous: Set<number>[] = []
      let cursor = 0
      while (cursor < 200) {
        const size = 1 + Math.floor(rand() * 30)
        previous.push(new Set(ids.slice(cursor, Math.min(200, cursor + size))))
        cursor += size
      }
      const candidates = Array.from({ length: 12 }, () =>
        Array.from({ length: 1 + Math.floor(rand() * 60) }, () => ids[Math.floor(rand() * ids.length)]),
      )
      const fast = overlapMatrix(candidates, previous)
      const naive = candidates.map((c) =>
        previous.map((p) => c.filter((id) => p.has(id)).length),
      )
      expect(fast).toEqual(naive)
    }
  })
})

describe('galaxy tracker identity and lines', () => {
  test('a split in the same run as a merge hands the absorbed uid back, with no merged line', () => {
    const d = driver()
    const B = range(0, 40)
    const A = range(40, 140)
    d.step([A, B], 40)
    const bUid = d.tracker.list.find((g) => g.count === 40)!.uid
    const bName = d.tracker.list.find((g) => g.count === 40)!.name
    const split = [[...range(0, 20), ...A], range(20, 40)]
    const events = [...d.step(split, 1), ...d.step(split, 80)]

    const fragment = d.tracker.list.find((g) => g.count === 20)!
    expect(fragment.uid).toBe(bUid)
    expect(fragment.name).toBe(bName)
    expect(events.some((e) => e.type === 'merged' || e.type === 'absorbed')).toBe(false)
  })

  test('a winner absorbed later by a bigger galaxy still announces the earlier absorption', () => {
    const d = driver()
    const B = range(0, 40)
    const A = range(40, 140)
    const C = range(140, 340)
    const bName = (() => {
      d.step([A, B, C], 40)
      return d.tracker.list.find((g) => g.count === 40)!.name
    })()
    const aName = d.tracker.list.find((g) => g.count === 100)!.name
    const events: GalaxyEvent[] = []
    events.push(...d.step([[...A, ...B], C], 1))
    events.push(...d.step([[...A, ...B, ...C]], 1))
    events.push(...d.step([[...A, ...B, ...C]], 80))

    const cName = d.tracker.list[0].name
    expect(events).toContainEqual({ type: 'merged', into: cName, absorbed: bName })
    expect(events).toContainEqual({ type: 'merged', into: cName, absorbed: aName })
    expect(events.filter((e) => e.type === 'merged' || e.type === 'absorbed')).toHaveLength(2)
  })

  test('a merge that holds is announced once, with the winner as into', () => {
    const d = driver()
    const B = range(0, 40)
    const A = range(40, 140)
    d.step([A, B], 40)
    const bName = d.tracker.list.find((g) => g.count === 40)!.name
    d.step([[...A, ...B]], 1)
    const events = d.step([[...A, ...B]], 80)
    expect(events.filter((e) => e.type === 'merged')).toHaveLength(1)
    expect(events.find((e) => e.type === 'merged')).toEqual({
      type: 'merged',
      into: d.tracker.list[0].name,
      absorbed: bName,
    })
  })

  test('a held absorption whose winner vanishes with no successor still announces a loud absorbed galaxy', () => {
    const d = driver()
    const B = range(0, 40)
    const A = range(40, 140)
    d.step([A, B], 40)
    const bName = d.tracker.list.find((g) => g.count === 40)!.name
    d.step([[...A, ...B]], 1)
    const events = d.step([B.slice(0, 5), range(140, 200)], 1)
    expect(events).toContainEqual({ type: 'dispersed', name: bName })
    expect(d.tracker.list.some((g) => g.count === 40 && g.name === bName)).toBe(false)
  })

  test('state maps stay bounded across many absorb and re-form cycles', () => {
    const d = driver()
    const tracker = d.tracker as unknown as { born: Map<number, unknown>; loud: Set<number>; initial: Set<number> }
    for (let cycle = 0; cycle < 150; cycle++) {
      const A = range(0, 60)
      const B = range(60, 120)
      d.step([A, B], 40)
      d.step([[...A, ...B]], 70)
    }
    expect(tracker.born.size).toBeLessThanOrEqual(4)
    expect(tracker.loud.size).toBeLessThanOrEqual(2)
    expect(tracker.initial.size).toBeLessThanOrEqual(2)
  })

  test('a rewind clears galaxies, counts the rewind, and gives fresh uids without events', () => {
    const d = driver()
    const A = range(0, 100)
    const B = range(100, 200)
    d.step([A, B], 40)
    const before = d.tracker.list.map((g) => g.uid)
    expect(d.tracker.rewinds).toBe(0)
    ;(d.tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => [] }
    const events = d.tracker.observe(sourceOf(340), 0.5, d.clock + 1) ?? []
    expect(d.tracker.rewinds).toBe(1)
    expect(events).toEqual([])
    expect(d.tracker.list).toEqual([])
    expect(d.tracker.announced).toEqual([])
    d.step([A, B], 40)
    expect(d.tracker.list.some((g) => before.includes(g.uid))).toBe(false)
  })

  test('established turns true once any galaxy lives 30 sim-s and 15 runs, below the 12-member bar', () => {
    const d = driver()
    d.step([range(0, 9)], 14)
    expect(d.tracker.established).toBe(false)
    d.step([range(0, 9)], 20)
    expect(d.tracker.list.length).toBe(1)
    expect(d.tracker.list[0].count).toBeLessThan(12)
    expect(d.tracker.established).toBe(true)
    expect(d.tracker.announced).toEqual([])
  })
})

describe('a universe met already running (resume at a slow rung)', () => {
  test('galaxies on the first run past 30 sim-s count as lived: established and announced at once', () => {
    const d = driver()
    d.time = 99
    const events = d.step([range(0, 14)])
    expect(d.tracker.list.length).toBe(1)
    expect(d.tracker.list[0].established).toBe(true)
    expect(d.tracker.established).toBe(true)
    expect(events.filter((e) => e.type === 'formed').length).toBe(1)
  })

  test('on the first run before 30 sim-s a galaxy still has to live its 30 sim-s', () => {
    const d = driver()
    d.time = 19
    d.step([range(0, 14)])
    expect(d.tracker.list[0].established).toBe(false)
    expect(d.tracker.established).toBe(false)
  })

  test('only the first run backdates: a galaxy that appears later, or after a restore, is new', () => {
    const d = driver()
    d.time = 99
    d.step([range(0, 14)])
    d.step([range(0, 14), range(100, 114)])
    const fresh = d.tracker.list.find((g) => g.members.has(100))
    expect(fresh?.established).toBe(false)
    const restored = driver()
    restored.tracker.importState(d.tracker.exportState())
    restored.time = 100
    restored.step([range(0, 14), range(100, 114), range(200, 214)])
    expect(restored.tracker.list.find((g) => g.members.has(200))?.established).toBe(false)
    expect(restored.tracker.list.find((g) => g.members.has(0))?.established).toBe(true)
  })

  test('at the world rung the sim clock stands still, and a backdated galaxy stays established', () => {
    const d = driver()
    d.time = 99
    d.step([range(0, 14)])
    const clock = d.time
    for (let k = 0; k < 40; k++) {
      d.clock += 2000
      ;(d.tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => [range(0, 14)] }
      d.tracker.observe(sourceOf(340), clock, d.clock)
    }
    expect(d.tracker.list[0].established).toBe(true)
  })
})

describe('galaxy label gate', () => {
  test('a 9-member galaxy is established only after 30 sim-s and 15 runs, below the 12-member bar', () => {
    const d = driver()
    d.step([range(0, 9)], 14)
    const uid = d.tracker.list[0].uid
    expect(d.tracker.isEstablished(uid)).toBe(false)
    expect(d.tracker.list[0].established).toBe(false)
    d.step([range(0, 9)], 20)
    expect(d.tracker.list[0].count).toBe(9)
    expect(d.tracker.isEstablished(uid)).toBe(true)
    expect(d.tracker.list[0].established).toBe(true)
    expect(d.tracker.announced).toEqual([])
  })
})

describe('galaxy age never falls', () => {
  test('a galaxy whose oldest member dies or leaves keeps its age from the first member birth', () => {
    const source = sourceOf(340)
    ;(source.age as number[])[0] = 500
    const d = driver(7, source)
    d.step([range(0, 340)])
    const uid = d.tracker.list[0].uid
    const first = d.tracker.ageOf(uid, d.time) ?? Number.NaN
    expect(first).toBe(500)
    ;(source.kind as number[])[0] = Kind.WhiteDwarf
    let last = first
    for (let k = 0; k < 5; k++) {
      d.step([range(0, 340)])
      const now = d.tracker.ageOf(uid, d.time) ?? Number.NaN
      expect(now).toBeGreaterThanOrEqual(last)
      last = now
    }
    d.step([range(1, 340)], 3)
    expect(d.tracker.list.some((g) => g.uid === uid)).toBe(true)
    const left = d.tracker.ageOf(uid, d.time) ?? Number.NaN
    expect(left).toBeGreaterThanOrEqual(last)
  })

  test('a save without births loads with no age floor, then gets a finite age on the next run', () => {
    const source = sourceOf(340)
    const d = driver(7, source)
    d.step([range(0, 340)])
    const uid = d.tracker.list[0].uid
    const old = { ...d.tracker.exportState(), births: undefined }
    const restored = new GalaxyTracker(7)
    restored.importState(old as Parameters<GalaxyTracker['importState']>[0])
    expect(restored.ageOf(uid, d.time)).toBeUndefined()
    ;(restored as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => [range(0, 340)] }
    restored.observe(source, d.time + 1, d.clock + 2000)
    const age = restored.ageOf(uid, d.time + 1)
    expect(age).toBeDefined()
    expect(Number.isFinite(age ?? Number.NaN)).toBe(true)
    expect(age ?? 0).toBeGreaterThan(0)
  })
})
