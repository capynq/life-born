import { describe, expect, test } from 'bun:test'
import { SIM } from '../src/config'
import {
  defineFeature,
  EventBus,
  InteractionTable,
  Region,
  SnapshotRing,
  type SimEvent,
} from '../src/engine'
import { bangFeature } from '../src/features/bang'
import { haloFeature } from '../src/features/halo'
import { Kind } from '../src/sim/bodies'

declare module '../src/engine/events' {
  interface EventMap {
    probeLaunched: { speed: number }
  }
}

function makeRegion(seed: number): Region {
  return new Region(seed, SIM).install(haloFeature()).install(bangFeature)
}

describe('EventBus', () => {
  test('delivers stamped events, supports unsubscribe and drains in order', () => {
    let now = 0
    const bus = new EventBus(() => now)
    const seen: SimEvent[] = []
    const off = bus.on('bang', (e) => {
      seen.push(e)
    })
    now = 1.5
    bus.emit('bang', { count: 7 })
    expect(seen).toEqual([{ type: 'bang', time: 1.5, count: 7 }])
    off()
    now = 2
    bus.emit('bang', { count: 8 })
    expect(seen).toHaveLength(1)
    bus.emit('inflationEnd', {})
    expect(bus.size).toBe(3)
    expect(bus.drain()).toEqual([
      { type: 'bang', time: 1.5, count: 7 },
      { type: 'bang', time: 2, count: 8 },
      { type: 'inflationEnd', time: 2 },
    ])
    expect(bus.size).toBe(0)
    expect(bus.drain()).toEqual([])
  })

  test('declaration-merged custom event types compile and flow through the bus', () => {
    const bus = new EventBus(() => 3)
    const speeds: number[] = []
    bus.on('probeLaunched', (e) => {
      speeds.push(e.speed)
    })
    bus.emit('probeLaunched', { speed: 12 })
    expect(speeds).toEqual([12])
    expect(bus.drain()).toEqual([{ type: 'probeLaunched', time: 3, speed: 12 }])
  })
})

describe('ComponentTable with Region', () => {
  test('removing a body removes its tag and keeps the other tags on the right ids', () => {
    const region = new Region(1).install(defineFeature({ id: 'tags', components: ['tag'] }))
    const tags = region.component<string>('tag')
    const a = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 1 })
    const b = region.addBody({ kind: Kind.Dust, x: 1, y: 0, mass: 1 })
    const c = region.addBody({ kind: Kind.Dust, x: 2, y: 0, mass: 1 })
    tags.set(a, 'A')
    tags.set(b, 'B')
    tags.set(c, 'C')
    expect(tags.size).toBe(3)

    region.removeBody(region.bodies.indexOf(a))
    expect(tags.has(a)).toBe(false)
    expect(tags.size).toBe(2)
    expect(tags.get(b)).toBe('B')
    expect(tags.get(c)).toBe('C')
    expect(region.bodies.id[region.bodies.indexOf(c)]).toBe(c)
  })
})

describe('Scheduler', () => {
  test('a rateHz system fires on its period with the accumulated dt', () => {
    const region = new Region(1, { G: SIM.G, dt: 1 / 60, softening: SIM.softening })
    const received: number[] = []
    region.install(
      defineFeature({
        id: 'rated',
        systems: [
          {
            id: 'rated.sys',
            phase: 'pre',
            order: 0,
            rateHz: 4,
            update: (_region, dt) => {
              received.push(dt)
            },
          },
        ],
      }),
    )
    for (let s = 0; s < 60; s++) {
      region.step()
    }
    expect(received).toHaveLength(4)
    const sum = received.reduce((total, dt) => total + dt, 0)
    expect(Math.abs(sum - 1)).toBeLessThan(1e-9)
  })

  test('systems run sorted by order', () => {
    const region = new Region(1)
    const trace: number[] = []
    const system = (id: string, order: number) => ({
      id,
      phase: 'pre' as const,
      order,
      update: (): void => {
        trace.push(order)
      },
    })
    region.install(defineFeature({ id: 'ordered', systems: [system('c', 2), system('a', 0), system('b', 1)] }))
    region.step()
    expect(trace).toEqual([0, 1, 2])
  })
})

describe('Commands and replay', () => {
  test('replaying a command log reproduces the trajectory exactly', () => {
    const a = makeRegion(11)
    for (let s = 0; s < 10; s++) {
      a.step()
    }
    a.enqueue({ type: 'bang' })
    for (let s = 0; s < 290; s++) {
      a.step()
    }

    const b = makeRegion(11)
    b.scheduleCommands(a.commandLog)
    for (let s = 0; s < 300; s++) {
      b.step()
    }

    expect(b.bodies.count).toBe(a.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(b.bodies.x[i]).toBe(a.bodies.x[i])
      expect(b.bodies.y[i]).toBe(a.bodies.y[i])
      expect(b.bodies.vx[i]).toBe(a.bodies.vx[i])
      expect(b.bodies.vy[i]).toBe(a.bodies.vy[i])
    }
    expect(b.commandLog).toEqual(a.commandLog)
  })
})

describe('Snapshot determinism', () => {
  test('a snapshot restored into a fresh region continues the same trajectory', () => {
    const a = makeRegion(4)
    a.enqueue({ type: 'bang' })
    for (let s = 0; s < 200; s++) {
      a.step()
    }
    const snapshot = a.snapshot()
    for (let s = 0; s < 200; s++) {
      a.step()
    }
    const count = a.bodies.count
    const p1x = Array.from(a.bodies.x.subarray(0, count))
    const p1y = Array.from(a.bodies.y.subarray(0, count))

    const b = makeRegion(999)
    b.restore(structuredClone(snapshot))
    for (let s = 0; s < 200; s++) {
      b.step()
    }
    expect(b.bodies.count).toBe(count)
    for (let i = 0; i < count; i++) {
      expect(b.bodies.x[i]).toBe(p1x[i])
      expect(b.bodies.y[i]).toBe(p1y[i])
    }
    expect(b.steps).toBe(a.steps)
    expect(b.time).toBe(a.time)
  })

  test('SnapshotRing keeps the newest snapshots and finds them by time', () => {
    const ring = new SnapshotRing(3)
    const base = new Region(1).snapshot()
    for (let t = 1; t <= 5; t++) {
      ring.push({ ...base, time: t })
    }
    expect(ring.all().map((s) => s.time)).toEqual([3, 4, 5])
    expect(ring.latestAtOrBefore(4.5)?.time).toBe(4)
    expect(ring.latestAtOrBefore(2)).toBeUndefined()
  })
})

describe('install', () => {
  test('validates dependencies, double installs and kind ids', () => {
    const region = new Region(1)
    expect(() => region.install(defineFeature({ id: 'needy', dependsOn: ['missing'] }))).toThrow(/missing/)

    const solo = defineFeature({ id: 'solo' })
    region.install(solo)
    expect(() => region.install(solo)).toThrow()

    expect(() =>
      region.install(
        defineFeature({
          id: 'kinder',
          kinds: [{ id: 0, name: 'Clash', collidable: true, visible: true, massless: false }],
        }),
      ),
    ).toThrow()
  })
})

describe('InteractionTable', () => {
  test('lookup is symmetric and handlers receive indices in kind order', () => {
    const table = new InteractionTable()
    const calls: [number, number][] = []
    table.set(1, 2, (_region, i, j) => {
      calls.push([i, j])
    })
    expect(table.get(2, 1)).toBeDefined()

    const region = new Region(1)
    const i = region.addBody({ kind: Kind.Planet, x: 0, y: 0, mass: 1 })
    const j = region.addBody({ kind: Kind.Star, x: 1, y: 0, mass: 1 })
    const indexI = region.bodies.indexOf(i)
    const indexJ = region.bodies.indexOf(j)
    expect(table.resolve(region, indexJ, indexI)).toBe(true)
    expect(calls).toEqual([[indexI, indexJ]])
  })
})
