import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { ClusterFinder, summarize, type GalaxySource } from '../src/galaxies/cluster'
import { identityOf } from '../src/galaxies/names'
import { shapeOf, sizeClassOf } from '../src/galaxies/morphology'
import {
  GalaxyTracker,
  RUN_INTERVAL_MS,
  RUN_SIM_STEP_S,
  RUN_WALL_FLOOR_MS,
  shouldRunTracker,
  type Galaxy,
  type GalaxyEvent,
} from '../src/galaxies/tracker'
import { GALAXY_LABEL_MAX, LABEL_FADE_CALLS, layoutGalaxyLabels, type LabelView } from '../src/galaxies/labels'
import { GalaxyToasts } from '../src/ui/toastPolicy'
import { say } from '../src/ui/messages'
import type { KeyValueStorage } from '../src/ui/onboarding'

const SEED = 7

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

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand())
}

interface Body {
  id: number
  kind: number
  x: number
  y: number
  vx: number
  vy: number
  mass: number
  age: number
}

function sourceOf(bodies: readonly Body[]): GalaxySource {
  const n = bodies.length
  const source = {
    count: n,
    id: new Uint32Array(n),
    kind: new Uint8Array(n),
    x: new Float64Array(n),
    y: new Float64Array(n),
    vx: new Float32Array(n),
    vy: new Float32Array(n),
    mass: new Float32Array(n),
    age: new Float32Array(n),
  }
  bodies.forEach((b, i) => {
    source.id[i] = b.id
    source.kind[i] = b.kind
    source.x[i] = b.x
    source.y[i] = b.y
    source.vx[i] = b.vx
    source.vy[i] = b.vy
    source.mass[i] = b.mass
    source.age[i] = b.age
  })
  return source
}

function clump(first: number, n: number, cx: number, cy: number, rand: () => number, spread = 0.05): Body[] {
  return Array.from({ length: n }, (_, k) => ({
    id: first + k,
    kind: Kind.Star,
    x: cx + (rand() - 0.5) * spread,
    y: cy + (rand() - 0.5) * spread,
    vx: 0,
    vy: 0,
    mass: 1,
    age: 1,
  }))
}

function field(rand: () => number, n = 40): Body[] {
  return Array.from({ length: n }, (_, k) => ({
    id: 1000 + k,
    kind: Kind.Star,
    x: (rand() - 0.5) * 2000,
    y: (rand() - 0.5) * 2000,
    vx: 0,
    vy: 0,
    mass: 1,
    age: 1,
  }))
}

function fakeGalaxy(uid: number, count: number, cx: number, radius: number): Galaxy {
  return {
    uid,
    name: `G${uid}`,
    tag: `LBG-${String(uid).padStart(4, '0')}`,
    anchorId: uid,
    count,
    members: new Set<number>(),
    cx,
    cy: 0,
    vx: 0,
    vy: 0,
    stellarMass: count,
    stars: count,
    whiteDwarfs: 0,
    neutronStars: 0,
    blackHoles: 0,
    radius,
    morph: 'ELLIPTICAL',
    vOverSigma: 0,
    axisRatio: 1,
    size: sizeClassOf(count),
  }
}

function memoryStore(): KeyValueStorage {
  const map = new Map<string, string>()
  return {
    get: (key) => map.get(key) ?? null,
    set: (key, value) => {
      map.set(key, value)
    },
  }
}

describe('friends-of-friends clustering', () => {
  test('two separated blobs give two galaxies, and fewer than eight members give none', () => {
    const rand = mulberry32(1)
    const bodies = [...clump(1, 10, 0, 0, rand), ...clump(11, 10, 100, 0, rand)]
    const groups = new ClusterFinder().find(sourceOf(bodies))
    expect(groups.map((g) => g.length).sort((a, b) => a - b)).toEqual([10, 10])

    const few = new ClusterFinder().find(sourceOf(clump(1, 7, 0, 0, rand)))
    expect(few).toEqual([])
  })
})

describe('galaxy identity', () => {
  test('names are deterministic for (worldSeed, anchorId) and carry a catalogue tag', () => {
    const first = identityOf(SEED, 42)
    expect(identityOf(SEED, 42)).toEqual(first)
    expect(first.tag).toMatch(/^LBG-\d{4}$/)
    expect(first.name).toMatch(/^[A-Z][a-z]+$/)
    const distinct = new Set<string>()
    for (let anchor = 1; anchor <= 50; anchor++) {
      distinct.add(identityOf(SEED, anchor).name)
    }
    expect(distinct.size).toBeGreaterThan(40)
  })

  test('the anchor is the most massive black hole, otherwise the smallest id', () => {
    const rand = mulberry32(2)
    const bodies = clump(1, 10, 0, 0, rand)
    expect(summarize(sourceOf(bodies), bodies.map((_, i) => i)).anchorId).toBe(1)
    bodies[6] = { ...bodies[6], kind: Kind.BlackHole, mass: 9 }
    bodies[2] = { ...bodies[2], kind: Kind.BlackHole, mass: 4 }
    expect(summarize(sourceOf(bodies), bodies.map((_, i) => i)).anchorId).toBe(7)
  })

  test('a new cluster inherits the name at 50% overlap or more, and gets a fresh name below', () => {
    const rand = mulberry32(3)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(sourceOf([...clump(1, 12, 0, 0, rand), ...background]), 1, 1000)
    const original = tracker.list[0]
    expect(original.name).toBe(identityOf(SEED, 1).name)
    const settle = [...clump(1, 12, 0, 0, rand), ...background]
    expect(settleRuns(tracker, settle, 3, 29)).toEqual([])

    const kept = [...clump(1, 8, 0, 0, rand), ...clump(11, 4, 0, 0, rand), ...background]
    const events = tracker.observe(sourceOf(kept), 31, 31000)
    expect(events).toEqual([{ type: 'formed', name: original.name }])
    expect(tracker.list[0].uid).toBe(original.uid)
    expect(tracker.list[0].name).toBe(original.name)

    const scattered = [...clump(7, 4, 0, 0, rand), ...clump(21, 6, 0, 0, rand), ...background]
    const next = tracker.observe(sourceOf(scattered), 33, 33000)
    expect(next).not.toBeNull()
    expect(next).toContainEqual({ type: 'dispersed', name: original.name })
    expect(tracker.list[0].uid).not.toBe(original.uid)
    expect(tracker.list[0].name).toBe(identityOf(SEED, 7).name)
  })

  test('runs are throttled to the two-second interval', () => {
    const rand = mulberry32(4)
    const tracker = new GalaxyTracker(SEED)
    const source = sourceOf([...clump(1, 10, 0, 0, rand), ...field(rand)])
    expect(tracker.observe(source, 1, 0)).not.toBeNull()
    expect(tracker.observe(source, 2, RUN_INTERVAL_MS - 1)).toBeNull()
    expect(tracker.observe(source, 3, RUN_INTERVAL_MS)).not.toBeNull()
  })
})

function settleRuns(tracker: GalaxyTracker, bodies: Body[], from: number, to: number, wallOffset = 0): GalaxyEvent[] {
  const events: GalaxyEvent[] = []
  for (let t = from; t <= to; t += 2) {
    events.push(...(tracker.observe(sourceOf(bodies), t, wallOffset + t * 1000) ?? []))
  }
  return events
}

describe('merger detection', () => {
  test('a cluster holding 30% or more of two previous galaxies keeps the larger name and emits a merger', () => {
    const rand = mulberry32(5)
    const tracker = new GalaxyTracker(SEED)
    const apart = [...clump(1, 12, 0, 0, rand), ...clump(21, 12, 100, 0, rand), ...field(rand)]
    tracker.observe(sourceOf(apart), 1, 1000)
    expect(tracker.list.length).toBe(2)
    const [larger, smaller] = [...tracker.list].sort((a, b) => a.uid - b.uid)
    expect(settleRuns(tracker, apart, 3, 29)).toEqual([])

    const merged = [...clump(1, 12, 0, 0, rand), ...clump(21, 12, 0, 0, rand), ...field(rand)]
    const early = settleRuns(tracker, merged, 31, 89)
    expect(early.filter((e) => e.type !== 'formed')).toEqual([])
    const events = tracker.observe(sourceOf(merged), 91, 91000) as GalaxyEvent[]
    expect(events).toEqual([{ type: 'merged', into: larger.name, absorbed: smaller.name }])
    expect(tracker.list.length).toBe(1)
    expect(tracker.list[0].name).toBe(larger.name)
    expect(tracker.list[0].uid).toBe(larger.uid)
  })
})


describe('merger hold', () => {
  function twoGroups(rand: () => number, background: Body[], together: boolean, sizeB = 12): GalaxySource {
    return sourceOf([...clump(1, 12, 0, 0, rand), ...clump(101, sizeB, together ? 0 : 100, 0, rand), ...background])
  }

  function at(ids: number[], cx: number, rand: () => number): Body[] {
    return ids.map((id) => ({ id, kind: Kind.Star, x: cx + (rand() - 0.5) * 0.05, y: (rand() - 0.5) * 0.05, vx: 0, vy: 0, mass: 1, age: 1 }))
  }

  test('a pair that flaps every two seconds announces only the two early formations', () => {
    const rand = mulberry32(9)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(twoGroups(rand, background, false), 0, 0)
    const announced: GalaxyEvent[] = []
    const counts = new Set<number>()
    const separated: string[][] = []
    for (let k = 1; k <= 120; k++) {
      const together = k > 20 && k % 2 === 0
      announced.push(...(tracker.observe(twoGroups(rand, background, together), 2 * k, RUN_INTERVAL_MS * k) ?? []))
      counts.add(tracker.list.length)
      if (!together) {
        separated.push(tracker.list.map((g) => g.name).sort())
      }
    }
    expect(counts).toEqual(new Set([1, 2]))
    expect(announced).toEqual([
      { type: 'formed', name: identityOf(SEED, 1).name },
      { type: 'formed', name: identityOf(SEED, 101).name },
    ])
    const both = [identityOf(SEED, 1).name, identityOf(SEED, 101).name].sort()
    for (const names of separated) {
      expect(names).toEqual(both)
    }

    const stable: GalaxyEvent[] = []
    for (let k = 121; k <= 160; k++) {
      stable.push(...(tracker.observe(twoGroups(rand, background, true), 2 * k, RUN_INTERVAL_MS * k) ?? []))
    }
    expect(stable).toEqual([{ type: 'merged', into: identityOf(SEED, 1).name, absorbed: identityOf(SEED, 101).name }])
  })

  test('a rewind clears held joins and birth times, so no stale merger is announced', () => {
    const rand = mulberry32(15)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    const apart = [...clump(1, 12, 0, 0, rand), ...clump(101, 12, 100, 0, rand), ...background]
    const together = [...clump(1, 12, 0, 0, rand), ...clump(101, 12, 0, 0, rand), ...background]
    tracker.observe(sourceOf(apart), 0, 0)
    settleRuns(tracker, apart, 2, 40)
    tracker.observe(sourceOf(together), 42, 42000)
    const rewound = tracker.observe(sourceOf(together), 0, 44000) as GalaxyEvent[]
    expect(rewound.filter((e) => e.type !== 'formed')).toEqual([])
    const after = settleRuns(tracker, together, 2, 200, 100000)
    expect(after.length).toBeGreaterThan(0)
    expect(after.filter((e) => e.type === 'merged' || e.type === 'absorbed')).toEqual([])
  })

  test('a pair too young to count joins silently: neither a merger nor an absorption line', () => {
    const rand = mulberry32(10)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(twoGroups(rand, background, false), 0, 0)
    const events: GalaxyEvent[] = []
    for (let k = 1; k <= 40; k++) {
      events.push(...(tracker.observe(twoGroups(rand, background, k >= 5), 2 * k, RUN_INTERVAL_MS * k) ?? []))
    }
    expect(events.filter((e) => e.type !== 'formed')).toEqual([])
  })

  test('an unannounced small group joining is silent, with no toast', () => {
    const rand = mulberry32(11)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(twoGroups(rand, background, false, 9), 0, 0)
    const events: GalaxyEvent[] = []
    for (let k = 1; k <= 60; k++) {
      events.push(...(tracker.observe(twoGroups(rand, background, k >= 20, 9), 2 * k, RUN_INTERVAL_MS * k) ?? []))
    }
    const joins = events.filter((e) => e.type !== 'formed')
    expect(joins).toEqual([])
    expect(new GalaxyToasts(memoryStore()).observe(events, 0)).toEqual([{ ...say('galaxyForms', identityOf(SEED, 1).name), featured: true }])
  })

  test('an announced group that joins with few members gives a routine absorption line', () => {
    const rand = mulberry32(16)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(twoGroups(rand, background, false), 0, 0)
    const events: GalaxyEvent[] = []
    for (let k = 1; k <= 60; k++) {
      events.push(...(tracker.observe(twoGroups(rand, background, k >= 21, k >= 20 ? 9 : 12), 2 * k, RUN_INTERVAL_MS * k) ?? []))
    }
    expect(events.filter((e) => e.type !== 'formed')).toEqual([
      { type: 'absorbed', into: identityOf(SEED, 1).name, absorbed: identityOf(SEED, 101).name },
    ])
  })

  test('the tracker cadence: wall floor, sim step, wall interval and rewind', () => {
    expect(shouldRunTracker(1999, 0, 1, 0)).toBe(false)
    expect(shouldRunTracker(2000, 0, 1, 0)).toBe(true)
    expect(shouldRunTracker(250, 0, RUN_SIM_STEP_S, 0)).toBe(true)
    expect(shouldRunTracker(249, 0, 100, 0)).toBe(false)
    expect(shouldRunTracker(300, 0, RUN_SIM_STEP_S - 1, 0)).toBe(false)
    expect(shouldRunTracker(300, 0, 10, 0, 8)).toBe(true)
    expect(shouldRunTracker(RUN_WALL_FLOOR_MS + 1, RUN_WALL_FLOOR_MS + 1, 0, 40)).toBe(true)
    expect(shouldRunTracker(10, 5, 39, 40)).toBe(true)
  })

  test('a held merge survives a small unrelated fragment splitting off the winner', () => {
    const rand = mulberry32(13)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    const groupA = Array.from({ length: 12 }, (_, k) => k + 1)
    const groupB = Array.from({ length: 12 }, (_, k) => k + 101)
    const fragment = [1, 2, 3, 4, 101, 102, 103, 104]
    const scene = (k: number): Body[] => {
      if (k < 20) {
        return [...at(groupA, 0, rand), ...at(groupB, 100, rand), ...background]
      }
      if (k === 20) {
        return [...at(groupA, 0, rand), ...at(groupB, 0, rand), ...background]
      }
      return [
        ...at(groupA.slice(4), 0, rand),
        ...at(groupB.slice(4), 0, rand),
        ...at(fragment, 300, rand),
        ...background,
      ]
    }
    const events: GalaxyEvent[] = []
    tracker.observe(sourceOf(scene(0)), 0, 0)
    for (let k = 1; k <= 50; k++) {
      const found = tracker.observe(sourceOf(scene(k)), 2 * k, RUN_INTERVAL_MS * k) ?? []
      if (k >= 20) {
        events.push(...found)
      }
    }
    expect(events).toEqual([{ type: 'merged', into: identityOf(SEED, 1).name, absorbed: identityOf(SEED, 101).name }])
  })

  test('a flickering small group yields no formed or dispersed lines', () => {
    const rand = mulberry32(12)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    tracker.observe(sourceOf(background), 0, 0)
    const all: GalaxyEvent[] = []
    for (let k = 1; k <= 60; k++) {
      const group = k % 2 === 1 ? clump(201, 9, 500, 0, rand) : []
      all.push(...(tracker.observe(sourceOf([...group, ...background]), 2 * k, RUN_INTERVAL_MS * k) ?? []))
    }
    expect(all).toEqual([])
  })

  test('a stable galaxy is announced once, after it has lived 30 s', () => {
    const rand = mulberry32(14)
    const tracker = new GalaxyTracker(SEED)
    const background = field(rand)
    const found: { time: number; event: GalaxyEvent }[] = []
    for (let k = 0; k <= 40; k++) {
      const source = sourceOf([...clump(1, 12, 0, 0, rand), ...background])
      for (const event of tracker.observe(source, 2 * k, RUN_INTERVAL_MS * k) ?? []) {
        found.push({ time: 2 * k, event })
      }
    }
    expect(found).toEqual([{ time: 30, event: { type: 'formed', name: identityOf(SEED, 1).name } }])
  })
})

describe('morphology', () => {
  test('a rotating disc reads as DISC', () => {
    const rand = mulberry32(6)
    const bodies: Body[] = []
    for (let i = 0; i < 300; i++) {
      const r = 10 * Math.sqrt(rand())
      const a = rand() * Math.PI * 2
      const x = r * Math.cos(a)
      const y = r * Math.sin(a)
      const v = 1 + 0.02 * gaussian(rand)
      bodies.push({ id: i + 1, kind: Kind.Star, x, y, vx: (-y / r) * v, vy: (x / r) * v, mass: 1, age: 1 })
    }
    const source = sourceOf(bodies)
    const members = bodies.map((_, i) => i)
    const centre = summarize(source, members)
    const shape = shapeOf(source, members, centre.cx, centre.cy, centre.vx, centre.vy)
    expect(shape.morph).toBe('DISC')
    expect(shape.vOverSigma).toBeGreaterThan(1)
  })

  test('an isotropic random blob reads as ELLIPTICAL', () => {
    const rand = mulberry32(8)
    const bodies: Body[] = []
    for (let i = 0; i < 300; i++) {
      bodies.push({
        id: i + 1,
        kind: Kind.Star,
        x: 5 * gaussian(rand),
        y: 5 * gaussian(rand),
        vx: gaussian(rand),
        vy: gaussian(rand),
        mass: 1,
        age: 1,
      })
    }
    const source = sourceOf(bodies)
    const members = bodies.map((_, i) => i)
    const centre = summarize(source, members)
    const shape = shapeOf(source, members, centre.cx, centre.cy, centre.vx, centre.vy)
    expect(shape.morph).toBe('ELLIPTICAL')
    expect(shape.vOverSigma).toBeLessThan(1)
  })

  test('size classes split at 20 and 80 members', () => {
    expect(sizeClassOf(19)).toBe('DWARF')
    expect(sizeClassOf(20)).toBe('STANDARD')
    expect(sizeClassOf(80)).toBe('STANDARD')
    expect(sizeClassOf(81)).toBe('GIANT')
  })
})

describe('galaxy labels', () => {
  const view: LabelView = {
    zoom: 1,
    viewW: 1000,
    viewH: 1000,
    worldToScreenX: (wx) => wx + 500,
    worldToScreenY: (wy) => wy + 500,
  }

  test('at most twelve labels, larger galaxies first, tiny ones skipped', () => {
    const galaxies: Galaxy[] = []
    for (let k = 0; k < 15; k++) {
      galaxies.push(fakeGalaxy(k + 1, 8 + k, k * 10 - 70, 5))
    }
    galaxies.push(fakeGalaxy(99, 200, 0, 0.1))
    const labels = layoutGalaxyLabels(galaxies, view, [])
    expect(labels.length).toBe(GALAXY_LABEL_MAX)
    expect(labels.map((l) => l.uid)).not.toContain(99)
    const counts = labels.map((l) => galaxies.find((g) => g.uid === l.uid)?.count ?? 0)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(counts[0]).toBe(22)
  })

  test('labels fade out as the system view takes over', () => {
    const galaxies = [fakeGalaxy(1, 10, 0, 5)]
    expect(layoutGalaxyLabels(galaxies, { ...view, zoom: 100 }, [])).toEqual([])
    let lowZoom = layoutGalaxyLabels(galaxies, view, [])
    for (let k = 0; k < LABEL_FADE_CALLS; k++) {
      lowZoom = layoutGalaxyLabels(galaxies, view, [])
    }
    expect(lowZoom[0].alpha).toBe(1)
  })
})

describe('galaxy toasts', () => {
  test('formed and first merger are persistent once; later mergers are rate-limited', () => {
    const toasts = new GalaxyToasts(memoryStore())
    const formed: GalaxyEvent = { type: 'formed', name: 'Velor' }
    expect(toasts.observe([formed], 0)).toEqual([{ ...say('galaxyForms', 'Velor'), featured: true }])
    expect(toasts.observe([formed], 10000)).toEqual([])

    const merge: GalaxyEvent = { type: 'merged', into: 'Velor', absorbed: 'Ashka' }
    expect(toasts.observe([merge], 0)).toEqual([{ ...say('galaxyMerging', 'Velor', 'Ashka'), featured: true }])
    expect(toasts.observe([merge], 1000)).toEqual([])
    expect(toasts.observe([merge], 6000)).toEqual([say('galaxyMerging', 'Velor', 'Ashka')])
  })
})
