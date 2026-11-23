import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { feedState } from '../src/features/cosmosFeed'
import { hotHeld } from '../src/features/blackHoleJets/state'
import { remnantLedger } from '../src/features/remnantLimits'
import { SimHost } from '../src/worker/simHost'
import type { Region } from '../src/engine/region'
import type { SimEvent } from '../src/engine/events'
import { addSlowStarPair } from './slow-star-pair'

function boxAfterBang(seed = 3): Region {
  const host = new SimHost({ seed, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  return host.region
}

function clearStellarBodies(region: Region): void {
  const { bodies } = region
  for (let i = bodies.count - 1; i >= 0; i--) {
    if (bodies.kind[i] !== Kind.Halo) {
      region.removeBody(i)
    }
  }
}

function sweepsWithin(region: Region, steps: number, watch: (events: SimEvent[]) => boolean): boolean {
  const seen: SimEvent[] = []
  const collect = (event: SimEvent): void => {
    seen.push(event)
  }
  region.events.on('typeIa', collect)
  region.events.on('remnantCollapsed', collect)
  for (let s = 0; s < steps; s++) {
    region.step()
    if (watch(seen)) {
      return true
    }
  }
  return false
}

describe('galaxy A: dead stars over their limits', () => {
  test('a white dwarf over 4.2 explodes within one sweep and leaves no remnant', () => {
    const region = boxAfterBang()
    clearStellarBodies(region)
    const { bodies } = region
    const cx = region.period()!.lowX + region.period()!.size / 2
    const cy = region.period()!.lowY + region.period()!.size / 2
    const wd = region.addBody({ kind: Kind.WhiteDwarf, x: cx, y: cy, mass: 4.5 })
    const exploded = sweepsWithin(region, 16, (events) => events.some((e) => e.type === 'typeIa'))
    expect(exploded).toBe(true)
    expect(bodies.indexOf(wd)).toBe(-1)
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] === Kind.WhiteDwarf) {
        expect(bodies.mass[i]).toBeLessThanOrEqual(4.2)
      }
    }
    expect(remnantLedger(region).escaped).toBeGreaterThan(0)
  }, 30_000)

  test('a neutron star over 7 becomes a black hole of the same mass', () => {
    const region = boxAfterBang()
    clearStellarBodies(region)
    const { bodies } = region
    const cx = region.period()!.lowX + region.period()!.size / 2
    const cy = region.period()!.lowY + region.period()!.size / 2
    const ns = region.addBody({ kind: Kind.NeutronStar, x: cx, y: cy, mass: 8 })
    bodies.progenitor[bodies.indexOf(ns)] = 55
    let collapsed: Extract<SimEvent, { type: 'remnantCollapsed' }> | undefined
    region.events.on('remnantCollapsed', (event) => {
      collapsed = event
    })
    for (let s = 0; s < 16 && collapsed === undefined; s++) {
      region.step()
    }
    expect(collapsed).toBeDefined()
    expect(collapsed!.id).toBe(ns)
    expect(bodies.indexOf(ns)).toBe(-1)
    const hole = bodies.indexOf(collapsed!.newId)
    expect(hole).toBeGreaterThanOrEqual(0)
    expect(bodies.kind[hole]).toBe(Kind.BlackHole)
    expect(bodies.mass[hole]).toBe(collapsed!.mass)
    expect(bodies.progenitor[hole]).toBe(55)
    expect(collapsed!.mass).toBeGreaterThan(7)
  }, 30_000)
})

describe('galaxy A: the box keeps every baryon', () => {
  test('bodies + held + the quasar hot halo + escaped stay constant over an A run', () => {
    const region = boxAfterBang()
    const { bodies } = region
    const total = (): number => {
      let mass = 0
      for (let i = 0; i < bodies.count; i++) {
        const k = bodies.kind[i]
        if (k === Kind.Star || k === Kind.Dust || k === Kind.WhiteDwarf || k === Kind.NeutronStar || k === Kind.BlackHole) {
          mass += bodies.mass[i]
        }
      }
      const feed = feedState(region)
      const sum = (rec: Record<number, number>): number => Object.values(rec).reduce((s, m) => s + m, 0)
      return mass + feed.pool + sum(feed.owed) + sum(feed.due) + hotHeld(region) + remnantLedger(region).escaped
    }
    region.step()
    addSlowStarPair(region)
    const start = total()
    const steps = 2 * 60 * 30
    for (let s = 0; s < steps; s++) {
      region.step()
      if (s % 900 === 899) {
        expect(Math.abs(total() - start)).toBeLessThanOrEqual(1e-6 * start)
      }
    }
    expect(remnantLedger(region).escaped).toBeGreaterThan(0)
  }, 120_000)
})
