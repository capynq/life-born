import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import { GalaxyTracker, type GalaxyEvent } from '../src/galaxies/tracker'
import { FeedLog, noSubject, type FeedDraft } from '../src/ui/feedPolicy'
import { Milestones, STAR_PROMPT_AFTER_MS, type FirstKind } from '../src/ui/milestones'
import { RogueCauses } from '../src/ui/rogueCauses'
import { say } from '../src/ui/messages'
import { ToastPolicy } from '../src/ui/toastPolicy'

const SEED = 7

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

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

function clump(first: number, n: number, rand: () => number): Body[] {
  return Array.from({ length: n }, (_, k) => ({
    id: first + k,
    kind: Kind.Star,
    x: (rand() - 0.5) * 0.05,
    y: (rand() - 0.5) * 0.05,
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

function feedDraft(over: Partial<FeedDraft> = {}): FeedDraft {
  return { tier: 'routine', text: 'x', time: 0, subject: noSubject(), source: 'sim', ...over }
}

describe('FeedLog', () => {
  test('export then import behaves the same', () => {
    const log = new FeedLog()
    log.push(feedDraft({ pin: 'supernova', text: 'first', time: 1, tier: 'notable' }))
    log.push(feedDraft({ tidalGalaxy: 'Vorlor', text: 'tidal', time: 0, tier: 'notable' }))
    const copy = new FeedLog()
    copy.importState(roundTrip(log.exportState()))
    const pinAgain = feedDraft({ pin: 'supernova', text: 'again', time: 2 })
    const a = log.push(pinAgain)
    const b = copy.push(pinAgain)
    expect(b).toEqual(a)
    expect(b.pinned).toBe(false)
    const tidalAgain = feedDraft({ tidalGalaxy: 'Vorlor', text: 'tidal again', time: 100, tier: 'notable' })
    const c = log.push(tidalAgain)
    const d = copy.push(tidalAgain)
    expect(d).toEqual(c)
    expect(d.tier).toBe('routine')
  })
})

describe('GalaxyTracker', () => {
  test('export then import behaves the same', () => {
    const rand = seeded(9)
    const bodies = [...clump(1, 12, rand), ...field(rand)]
    const tracker = new GalaxyTracker(SEED)
    const events: GalaxyEvent[] = []
    for (let t = 1; t <= 31; t += 2) {
      events.push(...(tracker.observe(sourceOf(bodies), t, t * 1000) ?? []))
    }
    expect(events).toContainEqual({ type: 'formed', name: tracker.list[0].name })

    const copy = new GalaxyTracker(SEED)
    copy.importState(roundTrip(tracker.exportState()))
    const source = sourceOf(bodies)
    const expected = tracker.observe(source, 33, 33000)
    const actual = copy.observe(source, 33, 33000)
    expect(actual).toEqual(expected)
    expect(actual?.some((e) => e.type === 'formed')).toBe(false)
    expect(copy.list.map((g) => [g.uid, g.name])).toEqual(tracker.list.map((g) => [g.uid, g.name]))
  })
})

describe('Milestones', () => {
  test('export then import behaves the same', () => {
    const replayed: FirstKind[] = []
    const original = new Milestones(() => {})
    original.notify('bang', 0)
    original.notify('star', 1000)
    const copy = new Milestones((kind) => {
      replayed.push(kind)
    })
    copy.importState(roundTrip(original.exportState()))
    copy.notify('star', 2000)
    original.notify('star', 2000)
    copy.notify('tick', STAR_PROMPT_AFTER_MS + 2000)
    original.notify('tick', STAR_PROMPT_AFTER_MS + 2000)
    expect(replayed).toEqual([])
    expect(copy.line).toEqual(original.line)
    expect(copy.line).toBeNull()
  })
})

describe('ToastPolicy', () => {
  test('export then import behaves the same', () => {
    const policy = new ToastPolicy()
    expect(policy.onPairs({ count: 1, pairStage: [1] })).toEqual([say('firstBinary')])
    const copy = new ToastPolicy()
    copy.importState(roundTrip(policy.exportState()))
    expect(copy.onPairs({ count: 1, pairStage: [1] })).toEqual([])
    expect(policy.onPairs({ count: 1, pairStage: [1] })).toEqual([])
  })
})

describe('RogueCauses', () => {
  test('export then import behaves the same', () => {
    const causes = new RogueCauses(2)
    causes.record(1, 0, { cause: 'tidal', rogue: true })
    causes.record(2, 0, { cause: 'nova', rogue: false, origin: 'Vorlor' })
    causes.get(1, 0)
    const copy = new RogueCauses(2)
    copy.importState(roundTrip(causes.exportState()))
    causes.record(3, 0, { cause: 'merge', rogue: true })
    copy.record(3, 0, { cause: 'merge', rogue: true })
    expect(copy.get(2, 0)).toBeUndefined()
    expect(copy.size).toBe(causes.size)
    expect(copy.get(1, 0)).toEqual(causes.get(1, 0))
    expect(copy.get(3, 0)).toEqual({ cause: 'merge', rogue: true })
  })
})
