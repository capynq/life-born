import { describe, expect, test } from 'bun:test'
import { BLACK_HOLE, GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { jetState } from '../src/features/blackHoleJets'
import { collisionsFeature } from '../src/features/collisions'
import { dustCap, dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { Kind } from '../src/sim/bodies'

type JetEvent = Extract<SimEvent, { type: 'blackHoleJet' }>

const HOLE_ID = 1

function makeRegion(seed = 5): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
}

function setCap(region: Region, cap: number): void {
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: 2500, collisions: 0 })).cap = cap
}

function withBh(values: Partial<Record<'retain', number>>, body: () => void): void {
  const saved = { absorbStick: BLACK_HOLE.absorbStick, radiusScale: BLACK_HOLE.radiusScale, retain: BLACK_HOLE.retain }
  Object.assign(BLACK_HOLE, { absorbStick: 1, radiusScale: 1 }, values)
  try {
    body()
  } finally {
    Object.assign(BLACK_HOLE, saved)
  }
}

function absorbSetup(cap: number): Region {
  const region = makeRegion()
  setCap(region, cap)
  region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
  region.addBody({ kind: Kind.Star, x: -9, y: 0, vx: 0.5, vy: 0, mass: 12 })
  return region
}

function run(region: Region, steps: number): SimEvent[] {
  const events: SimEvent[] = []
  for (let s = 0; s < steps; s++) {
    region.step()
    events.push(...region.events.drain())
  }
  return events
}

function jetsOf(events: SimEvent[]): JetEvent[] {
  return events.flatMap((e) => (e.type === 'blackHoleJet' ? [e] : []))
}

describe('black hole jets', () => {
  test('mass and momentum are conserved exactly across absorption and jet emission', () => {
    withBh({ retain: 0.5 }, () => {
      const region = absorbSetup(400)
      const mass0 = 212
      const px0 = 12 * 0.5
      const events: SimEvent[] = []
      for (let s = 0; s < 150; s++) {
        region.step()
        const { bodies } = region
        const p = bodies.momentum()
        expect(Math.abs(bodies.totalMass() - mass0)).toBeLessThanOrEqual(1e-9 * mass0)
        expect(Math.abs(p.px - px0)).toBeLessThanOrEqual(1e-9 * px0)
        expect(Math.abs(p.py)).toBeLessThanOrEqual(1e-9 * px0)
        events.push(...region.events.drain())
      }
      expect(jetsOf(events).length).toBeGreaterThan(0)
      expect(events.some((e) => e.type === 'starCollision')).toBe(false)
      expect(dustCap(region)).toBe(400)
    })
  })

  test('with no headroom the owed mass waits unemitted and drains once headroom appears', () => {
    withBh({ retain: 0.5 }, () => {
      const region = absorbSetup(0)
      const blocked = run(region, 60)
      expect(jetState(region).owed[HOLE_ID]).toBeCloseTo(6, 9)
      expect(jetsOf(blocked)).toHaveLength(0)
      expect(region.bodies.count).toBe(1)

      setCap(region, 400)
      const drained = run(region, 60)
      expect(jetsOf(drained)).toHaveLength(1)
      expect(jetState(region).owed[HOLE_ID]).toBeUndefined()
      expect(region.bodies.count).toBe(25)
    })
  })

  test('jet parcels leave in symmetric pairs within the spread of the axis and escape the hole', () => {
    withBh({ retain: 0.5 }, () => {
      const region = makeRegion()
      setCap(region, 400)
      region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
      jetState(region).owed[HOLE_ID] = 10
      const before = region.bodies.count

      let jet: JetEvent | undefined
      for (let s = 0; s < 60 && jet === undefined; s++) {
        region.step()
        jet = jetsOf(region.events.drain())[0]
      }
      expect(jet).toBeDefined()
      if (jet === undefined) {
        return
      }
      const { bodies } = region
      let forward = 0
      let backward = 0
      const start = new Map<number, number>()
      for (let i = before; i < bodies.count; i++) {
        const phi = Math.atan2(bodies.vy[i], bodies.vx[i])
        const dev = Math.abs(Math.atan2(Math.sin(phi - jet.angle), Math.cos(phi - jet.angle)))
        expect(Math.min(dev, Math.PI - dev)).toBeLessThanOrEqual(BLACK_HOLE.jetSpread + 1e-9)
        if (dev < Math.PI / 2) {
          forward++
        } else {
          backward++
        }
        start.set(bodies.id[i], Math.hypot(bodies.x[i] - bodies.x[0], bodies.y[i] - bodies.y[0]))
      }
      expect(forward).toBeGreaterThan(0)
      expect(forward).toBe(backward)

      run(region, 60)
      for (let i = before; i < bodies.count; i++) {
        const d0 = start.get(bodies.id[i]) ?? NaN
        const d1 = Math.hypot(bodies.x[i] - bodies.x[0], bodies.y[i] - bodies.y[0])
        expect(d1).toBeGreaterThan(d0)
      }
    })
  })

  test('with retain 1 nothing is owed and nothing is emitted', () => {
    withBh({ retain: 1 }, () => {
      const region = absorbSetup(400)
      const events = run(region, 120)
      expect(Object.keys(jetState(region).owed)).toHaveLength(0)
      expect(jetsOf(events)).toHaveLength(0)
      expect(region.bodies.count).toBe(1)
      expect(region.bodies.mass[0]).toBe(212)
    })
  })

  test('two identical runs produce identical bodies and events', () => {
    withBh({ retain: 0.5 }, () => {
      const a = absorbSetup(400)
      const ea = run(a, 150)
      const b = absorbSetup(400)
      const eb = run(b, 150)
      expect(a.bodies.count).toBe(b.bodies.count)
      for (let i = 0; i < a.bodies.count; i++) {
        expect(a.bodies.x[i] === b.bodies.x[i]).toBe(true)
        expect(a.bodies.y[i] === b.bodies.y[i]).toBe(true)
        expect(a.bodies.vx[i] === b.bodies.vx[i]).toBe(true)
        expect(a.bodies.vy[i] === b.bodies.vy[i]).toBe(true)
        expect(a.bodies.mass[i] === b.bodies.mass[i]).toBe(true)
      }
      expect(ea).toEqual(eb)
    })
  })

  test('a snapshot taken with owed mass pending restores to an identical continuation', () => {
    withBh({ retain: 0.5 }, () => {
      const region = absorbSetup(0)
      run(region, 20)
      expect(jetState(region).owed[HOLE_ID]).toBeGreaterThan(0)
      const snap = region.snapshot()

      setCap(region, 400)
      const direct = run(region, 60)

      const resumed = makeRegion()
      resumed.restore(snap)
      setCap(resumed, 400)
      const replay = run(resumed, 60)

      expect(replay).toEqual(direct)
      expect(jetState(resumed).owed).toEqual(jetState(region).owed)
      expect(resumed.bodies.count).toBe(region.bodies.count)
      for (let i = 0; i < region.bodies.count; i++) {
        expect(resumed.bodies.x[i] === region.bodies.x[i]).toBe(true)
        expect(resumed.bodies.vy[i] === region.bodies.vy[i]).toBe(true)
        expect(resumed.bodies.mass[i] === region.bodies.mass[i]).toBe(true)
      }
    })
  })

  test('a black hole merge carries the absorbed hole owed mass into the survivor and drops its entry', () => {
    withBh({ retain: 0.5 }, () => {
      const region = makeRegion()
      setCap(region, 0)
      region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
      region.addBody({ kind: Kind.BlackHole, x: 3, y: 0, mass: 100 })
      const owed = jetState(region).owed
      owed[1] = 5
      owed[2] = 7
      run(region, 5)
      expect(region.bodies.count).toBe(1)
      expect(owed[2]).toBeUndefined()
      expect(owed[1]).toBeCloseTo(12, 9)
    })
  })
})
