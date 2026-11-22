import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { accountedMass, noWindHooks, withoutWind } from './mass-ledger'
import { GAME_SIM, LIMITS, STELLAR } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCap, dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { lifetimeOf, stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { remnantLedger } from '../src/features/remnantLimits'
import { starLedger } from '../src/features/starLedger'
import { fuelOf, setFuel } from '../src/features/stellarFuel'
import { Flag, Kind } from '../src/sim/bodies'
import { createGameRegion } from '../src/worker/simHost'

type Died = Extract<SimEvent, { type: 'starDied' }>

const DT = GAME_SIM.dt
const LONG_TIMEOUT_MS = 120000

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

function stellarRegion(seed: number, cap = 0): Region {
  const region = new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = cap
  return region
}

function run(region: Region, steps: number): SimEvent[] {
  const out: SimEvent[] = []
  for (let s = 0; s < steps; s++) {
    region.step()
    out.push(...region.events.drain())
  }
  return out
}

function stepUntilDeath(region: Region, maxSteps: number): Died | undefined {
  for (let s = 0; s < maxSteps; s++) {
    region.step()
    const died = region.events.drain().find((e): e is Died => e.type === 'starDied')
    if (died !== undefined) {
      return died
    }
  }
  return undefined
}

function starIndex(region: Region, id: number): number {
  return region.bodies.indexOf(id)
}

function kindCount(region: Region, kind: number): number {
  let n = 0
  for (let i = 0; i < region.bodies.count; i++) {
    if (region.bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

describe('lifetime', () => {
  test('tau follows the power law and is floored at minLifetime', () => {
    expect(lifetimeOf(12)).toBeCloseTo(3600, 9)
    expect(lifetimeOf(2.5)).toBeGreaterThan(180000)
    expect(lifetimeOf(2.5)).toBeLessThan(183000)
    expect(lifetimeOf(32)).toBeGreaterThan(305)
    expect(lifetimeOf(32)).toBeLessThan(315)
    expect(lifetimeOf(100)).toBe(STELLAR.minLifetime)
  })
})

describe('fuel and death timing', () => {
  test('a constant-mass star accumulates fuel and dies within one system tick of tau', () => {
    const region = stellarRegion(1)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 100 })
    run(region, 16)
    expect(fuelOf(region, id)).toBeGreaterThan(0)
    expect(fuelOf(region, id)).toBeLessThan(0.03)
    const died = stepUntilDeath(region, 2000)
    expect(died).toBeDefined()
    const tau = lifetimeOf(100)
    expect(died?.time).toBeGreaterThanOrEqual(tau - DT)
    expect(died?.time).toBeLessThanOrEqual(tau + 0.5 + DT)
  })

  test('adding mass mid-life shortens the remaining life', () => {
    const control = stellarRegion(2)
    control.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 40 })
    const controlDeath = stepUntilDeath(control, 8000)
    expect(controlDeath?.time ?? Infinity).toBeGreaterThan(150)

    const grown = stellarRegion(2)
    const id = grown.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 40 })
    run(grown, 300)
    grown.bodies.mass[starIndex(grown, id)] = 80
    const grownDeath = stepUntilDeath(grown, 8000)
    expect(grownDeath).toBeDefined()
    expect(grownDeath?.time ?? Infinity).toBeLessThan(60)
  }, LONG_TIMEOUT_MS)

  test('the Giant flag is set at fuel >= giantFrom and the star is still alive below 1', () => {
    const region = stellarRegion(3)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 100 })
    setFuel(region, id, STELLAR.giantFrom - 0.01)
    run(region, 20)
    const index = starIndex(region, id)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(region.bodies.kind[index]).toBe(Kind.Star)
    expect(region.bodies.flags[index] & Flag.Giant).toBe(Flag.Giant)
  })

  test('a star below the giant threshold carries no Giant flag', () => {
    const region = stellarRegion(3)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    run(region, 20)
    expect(region.bodies.flags[starIndex(region, id)] & Flag.Giant).toBe(0)
  })
})

describe('end states by mass', () => {
  function killed(mass: number, cap = 400): { died: Died; region: Region } {
    const region = stellarRegion(4, cap)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass })
    setFuel(region, id, 1)
    const died = stepUntilDeath(region, 60)
    expect(died).toBeDefined()
    return { died: died as Died, region }
  }

  test('m = 10 becomes a white dwarf with the nebula remnant rule', () => {
    const { died, region } = killed(10)
    expect(died.end).toBe('whiteDwarf')
    expect(died.supernova).toBe(false)
    const remnant = region.bodies.indexOf(died.remnantId)
    expect(region.bodies.kind[remnant]).toBe(Kind.WhiteDwarf)
    expect(region.bodies.mass[remnant]).toBeCloseTo(2.5, 9)
  })

  test('m = 40 becomes a neutron star with mass 4.2', () => {
    const { died, region } = killed(40)
    expect(died.end).toBe('neutronStar')
    expect(died.supernova).toBe(true)
    const remnant = region.bodies.indexOf(died.remnantId)
    expect(region.bodies.kind[remnant]).toBe(Kind.NeutronStar)
    expect(region.bodies.mass[remnant]).toBeCloseTo(4.2, 6)
  })

  test('m = 80 becomes a black hole with bhFraction of the mass and counts as a stellar hole', () => {
    const { died, region } = killed(80)
    expect(died.end).toBe('blackHole')
    expect(died.supernova).toBe(true)
    const remnant = region.bodies.indexOf(died.remnantId)
    expect(region.bodies.kind[remnant]).toBe(Kind.BlackHole)
    expect(region.bodies.mass[remnant]).toBeCloseTo(STELLAR.bhFraction * 80, 6)
    expect(starLedger(region).stellarHoleMass).toBeCloseTo(STELLAR.bhFraction * 80, 6)
  })
})

describe('death conservation', () => {
  test('mass and momentum are conserved across a death with ejecta', () => {
    withoutWind(() => {
      const region = stellarRegion(5, 400)
      const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 3, vy: -2, mass: 40 })
      setFuel(region, id, 1)
      const massBefore = region.bodies.totalMass()
      const pBefore = region.bodies.momentum()
      const died = stepUntilDeath(region, 60)
      expect(died?.ejectaMass).toBeGreaterThan(30)
      const pAfter = region.bodies.momentum()
      const scale = massBefore * Math.hypot(3, 2)
      expect(Math.abs(region.bodies.totalMass() - massBefore)).toBeLessThan(1e-9 * massBefore)
      expect(Math.hypot(pAfter.px - pBefore.px, pAfter.py - pBefore.py)).toBeLessThan(1e-9 * scale)
    })
  })

  test('half the ejecta leaves the box as wind, and the ledger balances the mass', () => {
    const region = stellarRegion(5, 400)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 3, vy: -2, mass: 40 })
    setFuel(region, id, 1)
    const massBefore = region.bodies.totalMass()
    const died = stepUntilDeath(region, 60)
    expect(died?.ejectaMass).toBeGreaterThan(15)
    expect(remnantLedger(region).escaped).toBeGreaterThan(15)
    expect(Math.abs(accountedMass(region) - massBefore)).toBeLessThan(1e-9 * massBefore)
  })

  test('with headroom 0 the leftover leaves the box instead of joining the remnant, and the ledger balances the mass', () => {
    const region = stellarRegion(6, 0)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 3, vy: -2, mass: 40 })
    setFuel(region, id, 1)
    const massBefore = region.bodies.totalMass()
    const died = stepUntilDeath(region, 60)
    expect(died?.ejectaMass).toBe(0)
    const remnant = region.bodies.indexOf(died?.remnantId ?? -1)
    expect(region.bodies.mass[remnant]).toBeCloseTo(4.2, 9)
    expect(remnantLedger(region).birthVented).toBeGreaterThan(10)
    expect(region.bodies.count).toBe(1)
    expect(Math.abs(accountedMass(region) - massBefore)).toBeLessThan(1e-9 * massBefore)
  })

  test('a death does not change the dust cap and emits no starCollision', () => {
    const region = stellarRegion(7, 400)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 40 })
    setFuel(region, id, 1)
    const capBefore = dustCap(region)
    const events = run(region, 60)
    expect(events.some((e) => e.type === 'starDied')).toBe(true)
    expect(events.some((e) => e.type === 'starCollision')).toBe(false)
    expect(events.some((e) => e.type === 'capGrew')).toBe(false)
    expect(dustCap(region)).toBe(capBefore)
  })
})

describe('collision remnants and compact accretion', () => {
  noWindHooks()

  test('a star collision remnant gets the mass-weighted fuel of its parents', () => {
    const region = stellarRegion(8, 10)
    const a = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 20 })
    const b = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 30 })
    setFuel(region, a, 0.2)
    setFuel(region, b, 0.5)
    const events = run(region, 1)
    const collision = events.find((e) => e.type === 'starCollision')
    expect(collision).toBeDefined()
    const remnantKind = (collision as Extract<SimEvent, { type: 'starCollision' }>).remnantKind
    expect(remnantKind).toBe(Kind.Star)
    const remnantIndex = Array.from({ length: region.bodies.count }, (_, i) => i).find((i) => region.bodies.kind[i] === Kind.Star)
    expect(remnantIndex).toBeDefined()
    expect(region.bodies.mass[remnantIndex ?? 0]).toBeCloseTo(30, 6)
    expect(fuelOf(region, region.bodies.id[remnantIndex ?? 0])).toBeCloseTo((20 * 0.2 + 30 * 0.5) / 50, 2)
  })

  test('a black hole captures a white dwarf like a star', () => {
    const region = stellarRegion(9)
    region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    region.addBody({ kind: Kind.WhiteDwarf, x: 1.2, y: 0, mass: 2 })
    for (let s = 0; s < 30 && kindCount(region, Kind.WhiteDwarf) > 0; s++) {
      region.step()
    }
    expect(kindCount(region, Kind.WhiteDwarf)).toBe(0)
    expect(starLedger(region).holeSwallowedOther).toBeGreaterThanOrEqual(1)
  })

  test('a star and a white dwarf pass through each other in either mass order without merging', () => {
    const starHeavy = stellarRegion(10)
    starHeavy.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 20 })
    starHeavy.addBody({ kind: Kind.WhiteDwarf, x: 0, y: 0, mass: 2 })
    starHeavy.step()
    expect(starHeavy.bodies.count).toBe(2)
    expect(kindCount(starHeavy, Kind.Star)).toBe(1)
    expect(kindCount(starHeavy, Kind.WhiteDwarf)).toBe(1)

    const compactHeavy = stellarRegion(10)
    compactHeavy.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 3 })
    compactHeavy.addBody({ kind: Kind.WhiteDwarf, x: 0, y: 0, mass: 4 })
    compactHeavy.step()
    expect(compactHeavy.bodies.count).toBe(2)
    expect(kindCount(compactHeavy, Kind.Star)).toBe(1)
    expect(kindCount(compactHeavy, Kind.WhiteDwarf)).toBe(1)
  })
})

describe('snapshot and determinism', () => {
  function seededStars(region: Region): void {
    const masses = [40, 12, 100]
    masses.forEach((mass, k) => {
      const id = region.addBody({ kind: Kind.Star, x: k * 400, y: 0, mass })
      setFuel(region, id, 0.1 * (k + 1))
    })
  }

  test('snapshot, restore and continuation are identical with fuel present', () => {
    const a = stellarRegion(11, 100)
    seededStars(a)
    run(a, 300)
    a.events.drain()
    const snap = a.snapshot()
    const tail = run(a, 400)

    const b = stellarRegion(11, 100)
    b.restore(snap)
    const tailB = run(b, 400)

    expect(tailB).toEqual(tail)
    expect(b.bodies.count).toBe(a.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(b.bodies.x[i] === a.bodies.x[i]).toBe(true)
      expect(b.bodies.mass[i] === a.bodies.mass[i]).toBe(true)
      expect(b.bodies.kind[i]).toBe(a.bodies.kind[i])
      expect(fuelOf(b, b.bodies.id[i])).toBe(fuelOf(a, a.bodies.id[i]))
    }
  }, LONG_TIMEOUT_MS)

  test('two identical runs with deaths stay bit-identical', () => {
    const runOnce = (): { region: Region; events: SimEvent[] } => {
      const region = stellarRegion(12, 200)
      seededStars(region)
      return { region, events: run(region, 1000) }
    }
    const a = runOnce()
    const b = runOnce()
    expect(a.events.some((e) => e.type === 'starDied')).toBe(true)
    expect(b.events).toEqual(a.events)
    expect(b.region.bodies.count).toBe(a.region.bodies.count)
    for (let i = 0; i < a.region.bodies.count; i++) {
      expect(b.region.bodies.x[i] === a.region.bodies.x[i]).toBe(true)
    }
  }, LONG_TIMEOUT_MS)
})

describe('switches', () => {
  test('a disabled stellarEvolution feature produces no deaths', () => {
    const off = createGameRegion(1, { disable: ['stellarEvolution'] })
    off.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 100 })
    const offEvents = run(off, 900)
    expect(offEvents.some((e) => e.type === 'starDied')).toBe(false)
    expect(kindCount(off, Kind.Star)).toBe(1)

    const on = createGameRegion(1)
    on.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 100 })
    const onEvents = run(on, 900)
    expect(onEvents.some((e) => e.type === 'starDied')).toBe(true)
  }, LONG_TIMEOUT_MS)
})
