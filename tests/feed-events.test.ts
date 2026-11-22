import { describe, expect, test } from 'bun:test'
import type { SimEvent } from '../src/engine/events'
import { ignite, accretionFeature } from '../src/features/accretion'
import { Region } from '../src/engine/region'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { planetSystemsFeature } from '../src/features/planetSystems'
import { GAME_SIM } from '../src/config'
import { smbhFeature } from '../src/features/smbh'
import { Kind } from '../src/sim/bodies'
import { FeedQueue, JET_MIN_INTERVAL, toFeedRecords, type FeedRecord } from '../src/worker/feed'
import { SimHost } from '../src/worker/simHost'

function plainRegion(seed: number): Region {
  return new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(planetSystemsFeature)
}

const FRAME_MS = 1000 / 60

function jet(id: number, time: number): SimEvent {
  return { type: 'blackHoleJet', time, id, x: 0, y: 0, angle: 0, mass: 1 }
}

function bornStar(host: SimHost, x: number): number {
  const id = host.region.addBody({ kind: Kind.Dust, x, y: 0, mass: 12 })
  ignite(host.region, host.region.bodies.indexOf(id), 'pairs')
  return id
}

describe('feed records', () => {
  test('only whitelisted events are mapped, in order', () => {
    const events: SimEvent[] = [
      { type: 'bang', time: 0, count: 400 },
      { type: 'starBorn', time: 1, id: 7, x: 2, y: 3, mass: 12, z: 1 },
      { type: 'capGrew', time: 2, cap: 420, previous: 400 },
      { type: 'inflationEnd', time: 3 },
    ]
    const records = toFeedRecords(events, new Map())
    expect(records.map((r) => r.type)).toEqual(['starBorn', 'capGrew'])
    expect(records[0]).toEqual({ type: 'starBorn', time: 1, subjectId: 7, otherId: -1, x: 2, y: 3, value: 12, extra: { z: 1 } })
    expect(records[1]).toEqual({ type: 'capGrew', time: 2, subjectId: -1, otherId: -1, x: 0, y: 0, value: 420, extra: { previous: 400 } })
  })

  test('black-hole jets are rate-limited to one per hole per 10 s', () => {
    expect(JET_MIN_INTERVAL).toBe(10)
    const events = [jet(7, 0), jet(7, 5), jet(7, 10), jet(7, 10.5), jet(8, 5), jet(7, 19.9), jet(7, 20.5)]
    const records = toFeedRecords(events, new Map())
    const kept = records.filter((r) => r.type === 'blackHoleJet').map((r) => `${r.subjectId}@${r.time}`)
    expect(kept).toEqual(['7@0', '7@10', '8@5', '7@20.5'])
  })

  test('the jet limiter keeps state across calls', () => {
    const last = new Map<number, number>()
    expect(toFeedRecords([jet(3, 0)], last)).toHaveLength(1)
    expect(toFeedRecords([jet(3, 4)], last)).toHaveLength(0)
    expect(toFeedRecords([jet(3, 10)], last)).toHaveLength(1)
  })

  test('star collisions carry both ids and the remnant id; black-hole captures carry hole and star', () => {
    const region = plainRegion(5)
    const heavy = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 20 })
    ignite(region, region.bodies.indexOf(heavy), 'pairs')
    const light = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 14 })
    ignite(region, region.bodies.indexOf(light), 'pairs')
    const collided: FeedRecord[] = []
    for (let s = 0; s < 2; s++) {
      region.step()
      collided.push(...toFeedRecords(region.events.drain(), new Map()))
    }
    const collision = collided.find((r) => r.type === 'starCollision')
    expect(collision).toBeDefined()
    expect([collision?.subjectId, collision?.otherId].sort()).toEqual([heavy, light].sort())
    const remnantId = collision?.extra?.remnantId as number
    expect(region.bodies.kind[region.bodies.indexOf(remnantId)]).toBe(Kind.Star)

    const hole = plainRegion(6)
    const holeId = hole.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    const starId = hole.addBody({ kind: Kind.Star, x: 0.1, y: 0, mass: 12 })
    hole.step()
    const captured = toFeedRecords(hole.events.drain(), new Map())
    expect(captured).toContainEqual(expect.objectContaining({ type: 'blackHoleCapture', subjectId: holeId, otherId: starId }))
  })
})

describe('frame events', () => {
  test('each event appears in exactly one frame, in time order', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const first = bornStar(host, 0)
    const frameA = host.tick(FRAME_MS).frame
    const second = bornStar(host, 100)
    const frameB = host.tick(FRAME_MS).frame
    const frameC = host.tick(FRAME_MS).frame
    expect(frameA.events.map((r) => r.subjectId)).toEqual([first])
    expect(frameB.events.map((r) => r.subjectId)).toEqual([second])
    expect(frameC.events).toEqual([])
    const all = [...frameA.events, ...frameB.events, ...frameC.events]
    for (let i = 1; i < all.length; i++) {
      expect(all[i].time).toBeGreaterThanOrEqual(all[i - 1].time)
    }
  })

  test('nothing is lost when the page skips frames: the client queue collects every received frame', () => {
    const host = new SimHost({ seed: 2, budgetMs: Infinity })
    host.speed = 0
    const queue = new FeedQueue()
    const ids: number[] = []
    let latest = host.tick(FRAME_MS).frame
    queue.push(latest.events)
    for (let k = 0; k < 3; k++) {
      ids.push(bornStar(host, 50 * k))
      latest = host.tick(FRAME_MS).frame
      queue.push(latest.events)
    }
    expect(latest.events.map((r) => r.subjectId)).toEqual([ids[2]])
    expect(queue.take().map((r) => r.subjectId)).toEqual(ids)
    expect(queue.size).toBe(0)
  })

  test('recycled frames do not carry stale events', () => {
    const host = new SimHost({ seed: 3, budgetMs: Infinity })
    host.speed = 0
    bornStar(host, 0)
    const first = host.tick(FRAME_MS).frame
    expect(first.events).toHaveLength(1)
    host.handle({ type: 'recycle', frame: first })
    const second = host.tick(FRAME_MS).frame
    expect(second).toBe(first)
    expect(second.events).toEqual([])
  })
})

describe('compact absorption and heavier-star fields', () => {
  test('a star collision names the heavier star', () => {
    const region = plainRegion(5)
    const heavy = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 20 })
    ignite(region, region.bodies.indexOf(heavy), 'pairs')
    const light = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 14 })
    ignite(region, region.bodies.indexOf(light), 'pairs')
    const records: FeedRecord[] = []
    for (let s = 0; s < 2; s++) {
      region.step()
      records.push(...toFeedRecords(region.events.drain(), new Map()))
    }
    const collision = records.find((r) => r.type === 'starCollision')
    expect(collision?.extra?.heavyId).toBe(heavy)
  })

  test('a dwarf swallowed by a hole emits the compactAbsorbed sim event', () => {
    const region = plainRegion(6)
    const holeId = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    const dwarfId = region.addBody({ kind: Kind.WhiteDwarf, x: 0.1, y: 0, mass: 1 })
    region.step()
    const absorbed = region.events.drain().filter((e) => e.type === 'compactAbsorbed')
    expect(absorbed).toHaveLength(1)
    expect(absorbed[0]).toMatchObject({ type: 'compactAbsorbed', keepId: holeId, lostId: dwarfId, keepKind: Kind.BlackHole, lostKind: Kind.WhiteDwarf })
  })

  test('a hole merger with the cap off emits compactAbsorbed, with the cap on it does not', () => {
    const off = plainRegion(7)
    off.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    const lostOff = off.addBody({ kind: Kind.BlackHole, x: 0.1, y: 0, mass: 100 })
    off.step()
    const offEvents = off.events.drain()
    expect(offEvents.filter((e) => e.type === 'compactAbsorbed')).toEqual([expect.objectContaining({ lostId: lostOff, lostKind: Kind.BlackHole })])

    const on = new Region(7, GAME_SIM)
      .install(collisionsFeature)
      .install(dustCapFeature)
      .install(accretionFeature)
      .install(smbhFeature)
    on.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    on.addBody({ kind: Kind.BlackHole, x: 0.1, y: 0, mass: 100 })
    on.step()
    const onEvents = on.events.drain()
    expect(onEvents.some((e) => e.type === 'holesMerged')).toBe(true)
    expect(onEvents.some((e) => e.type === 'compactAbsorbed')).toBe(false)
  })

  test('toFeedRecords turns compactAbsorbed into a feed record that names the keeper and the lost body', () => {
    const event = { type: 'compactAbsorbed', time: 1, keepId: 1, lostId: 2, keepKind: Kind.BlackHole, lostKind: Kind.WhiteDwarf, x: 0, y: 0, mass: 1 } as SimEvent
    expect(toFeedRecords([event], new Map())).toEqual([
      expect.objectContaining({ type: 'compactAbsorbed', subjectId: 1, otherId: 2, extra: { keepKind: Kind.BlackHole, lostKind: Kind.WhiteDwarf } }),
    ])
  })
})
