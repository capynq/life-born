import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { addBirthMass, birthMassQuantile, emptyBirthMassHist } from '../src/features/birthMasses'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { birthMassHistOf, noteBirth, starLedger } from '../src/features/starLedger'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Bodies, Flag, Kind } from '../src/sim/bodies'
import { bodyStateHash, fullStateHash } from '../src/sim/stateHash'
import { rotationNow } from '../src/systems/spin'
import { pairDisplayOf, primaryMassOf, turningMassOf } from '../src/systems/pairDisplay'
import { cardLines, rogueCardLines } from '../src/ui/describeStar'
import { hoverTextOf } from '../src/ui/tooltip'
import { toFeedRecords } from '../src/worker/feed'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import { createGameRegion } from '../src/worker/simHost'

type Died = Extract<SimEvent, { type: 'starDied' }>

function handRegion(seed: number): Region {
  const region = new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(binariesFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 1000
  return region
}

function stepUntilDeath(region: Region, limit = 3000): Died {
  for (let s = 0; s < limit; s++) {
    region.step()
    const died = region.events.drain().find((e): e is Died => e.type === 'starDied')
    if (died !== undefined) {
      return died
    }
  }
  throw new Error('no star died')
}

describe('a remnant remembers its progenitor (CARD-1)', () => {
  test.each([
    [12, Kind.WhiteDwarf],
    [24, Kind.WhiteDwarf],
    [40, Kind.NeutronStar],
    [90, Kind.BlackHole],
  ])('a star of %p game mass leaves a body that keeps that mass as its progenitor', (mass, kind) => {
    const region = handRegion(3)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass })
    setFuel(region, id, 0.9999)
    const died = stepUntilDeath(region)
    const remnant = region.bodies.indexOf(died.remnantId)
    expect(region.bodies.kind[remnant]).toBe(kind)
    expect(region.bodies.progenitor[remnant]).toBe(died.mass)
    expect(region.bodies.mass[remnant]).toBeLessThan(died.mass)
    const frame = allocateFrame(256)
    fillFrame(region, frame)
    expect(frame.progenitor[remnant]).toBeCloseTo(died.mass, 3)
  })

  test('the neutron star left by a pair supernova keeps the dying star as its progenitor', () => {
    const region = handRegion(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 90 })
    attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
    setFuel(region, id, 0.9999)
    const died = stepUntilDeath(region)
    expect(died.pair).toBe(true)
    expect(died.mass).toBe(70)
    expect(region.bodies.progenitor[region.bodies.indexOf(died.remnantId)]).toBe(70)
  })

  test('a save keeps the column, and an older save without it reads 0', () => {
    const region = handRegion(3)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 24 })
    setFuel(region, id, 0.9999)
    const died = stepUntilDeath(region)
    const state = region.bodies.exportState()
    const resumed = new Bodies(1)
    resumed.importState(state)
    expect(resumed.progenitor[resumed.indexOf(died.remnantId)]).toBe(died.mass)
    delete state.arrays.progenitor
    const older = new Bodies(1)
    older.importState(state)
    expect(older.progenitor[older.indexOf(died.remnantId)]).toBe(0)
  })

  test('the card and the hover name the progenitor, not the remnant; an unknown progenitor shows only the remnant mass', () => {
    expect(cardLines(Kind.WhiteDwarf, 4.2, 0, 0, 0, undefined, { progenitor: 27 }).mass).toBe('MASS 1.4 SUN · 3.7 SUN WHEN A STAR')
    expect(cardLines(Kind.NeutronStar, 4.2, 0, 0, 0, undefined, { progenitor: 60 }).mass).toBe('MASS 1.4 SUN · 36 SUN WHEN A STAR')
    expect(hoverTextOf(Kind.WhiteDwarf, 4.2, 0, 27)).toBe('WHITE DWARF · 1.4 SUN · 3.7 SUN WHEN A STAR')
    expect(cardLines(Kind.WhiteDwarf, 4.2).mass).toBe('MASS 1.4 SUN')
    expect(hoverTextOf(Kind.WhiteDwarf, 4.2)).toBe('WHITE DWARF · 1.4 SUN')
  })
})

describe('a pair card counts its primary (CARD-2)', () => {
  const pair = (stage: number, mA: number, mB: number) => pairDisplayOf(1, 9, stage, mA, mB, 1)

  test('the time left runs on the primary\'s mass: A while both live, B once A is a white dwarf', () => {
    const living = pair(1, 14.4, 5.6)
    const afterA = pair(3, 4.2, 5.6)
    expect(living).not.toBeNull()
    expect(afterA).not.toBeNull()
    expect(primaryMassOf(living!)).toBe(14.4)
    expect(primaryMassOf(afterA!)).toBe(5.6)
  })

  test('the card uses that mass, not the pair\'s total, and labels the mass row as both stars', () => {
    const together = cardLines(Kind.Star, 20, 0, 100, 0.4, undefined, { lifeMass: 14.4, pair: pairDisplayOf(1, 9, 1, 14.4, 5.6, 1)! })
    const alone = cardLines(Kind.Star, 14.4, 0, 100, 0.4)
    expect(together.life).toBe(alone.life)
    expect(together.life).not.toBe(cardLines(Kind.Star, 20, 0, 100, 0.4).life)
    expect(together.mass).toBe('MASS 1.7 SUN · A + B')
  })
})

describe('the TURNS row of a binary counts the living star (LB-87)', () => {
  const pair = (stage: number, mA: number, mB: number) => pairDisplayOf(1, 9, stage, mA, mB, 1)

  test('a white dwarf and a star turn on the star\'s mass, a single body on its own, and a living pair on A', () => {
    const wdStar = pair(3, 4.2, 5.6)
    const living = pair(1, 14.4, 5.6)
    expect(wdStar).not.toBeNull()
    expect(living).not.toBeNull()
    expect(turningMassOf(9.8, wdStar)).toBe(5.6)
    expect(turningMassOf(20, living)).toBe(14.4)
    expect(turningMassOf(7, null)).toBe(7)
  })

  test('the spin read for a white dwarf and star pair differs from the one read off the pair\'s total mass', () => {
    const wdStar = pair(3, 4.2, 5.6)
    const age = 20
    const fuel = 0.5
    const onStar = rotationNow(Kind.Star, turningMassOf(9.8, wdStar), age, fuel, 0, 0)
    expect(onStar).toEqual(rotationNow(Kind.Star, 5.6, age, fuel, 0, 0))
    expect(onStar.omega).not.toBe(rotationNow(Kind.Star, 9.8, age, fuel, 0, 0).omega)
  })
})

describe('the giant flag follows the fuel (CARD-3)', () => {
  test('the survivor of a pair supernova stops being a giant when it takes over a young companion\'s fuel', () => {
    const region = handRegion(5)
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 90 })
    attachPair(region, id, { regime: 'wide', a0: 100, e: 0, mA: 70, mB: 20 })
    setFuel(region, id, 0.995)
    region.component<PairRecord>(BINARY_COMPONENT).get(id)!.fuelB = 0.02
    const died = stepUntilDeath(region)
    expect(died.pair).toBe(true)
    const survivor = region.bodies.indexOf(id)
    expect(region.bodies.kind[survivor]).toBe(Kind.Star)
    expect((region.bodies.flags[survivor] & Flag.Giant) !== 0).toBe(false)
  })

  test('a stale flag on a young single star is cleared at the next tick, and a real giant keeps it', () => {
    const region = handRegion(7)
    const young = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 6 })
    const old = region.addBody({ kind: Kind.Star, x: 500, y: 0, mass: 24 })
    setFuel(region, young, 0.02)
    setFuel(region, old, 0.95)
    region.bodies.flags[region.bodies.indexOf(young)] |= Flag.Giant
    for (let s = 0; s < 60; s++) {
      region.step()
    }
    expect((region.bodies.flags[region.bodies.indexOf(young)] & Flag.Giant) !== 0).toBe(false)
    expect((region.bodies.flags[region.bodies.indexOf(old)] & Flag.Giant) !== 0).toBe(true)
  })

  test('the card shows the true time left, not a clamp at a tenth of the lifetime', () => {
    const real = cardLines(Kind.Star, 6, 0, 391, 0.02).life
    const stale = cardLines(Kind.Star, 6, Flag.Giant, 391, 0.02).life
    expect(stale).toBe(real)
  })
})

describe('the rogue card gives its mass in Earth masses (CARD-4)', () => {
  test('it has a unit', () => {
    expect(rogueCardLines(4.2, 10, 'LB-1', 0, 'ejected').mass).toMatch(/^MASS 4\.2 EARTH/)
  })
})

describe('the metals row for remnants (CARD-9)', () => {
  function solarStarDying(): { region: Region; id: number } {
    const region = createGameRegion(1, {})
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 24 })
    region.bodies.metal[region.bodies.indexOf(id)] = 24 * 0.0134 * 1.5
    setFuel(region, id, 0.9999)
    return { region, id }
  }

  test('a white dwarf ships its progenitor\'s birth metals in the frame', () => {
    const { region } = solarStarDying()
    const died = stepUntilDeath(region)
    const frame = allocateFrame(256)
    fillFrame(region, frame)
    const at = region.bodies.indexOf(died.remnantId)
    expect(region.bodies.kind[at]).toBe(Kind.WhiteDwarf)
    expect(frame.z[at]).toBeCloseTo(1.5, 3)
  })

  test('a remnant older than the tracer reads unknown, not pristine', () => {
    const { region } = solarStarDying()
    const died = stepUntilDeath(region)
    const remnant = region.bodies.indexOf(died.remnantId)
    region.bodies.age[remnant] = 5
    const ledger = region.featureState.metals as { since?: number }
    ledger.since = region.time
    const frame = allocateFrame(256)
    fillFrame(region, frame)
    expect(frame.z[remnant]).toBe(-1)
  })
})

describe('the birth event carries the metals (L08-12)', () => {
  test('a star born from metal-rich gas says so in its birth event and its feed record', () => {
    const region = createGameRegion(1, {})
    const gas = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 14 })
    region.bodies.metal[region.bodies.indexOf(gas)] = 14 * METALS.solar * 2.5
    ignite(region, region.bodies.indexOf(gas), 'accretion')
    const events = region.events.drain()
    const born = events.find((e) => e.type === 'starBorn')
    expect(born?.type === 'starBorn' ? born.z : Number.NaN).toBeCloseTo(2.5, 6)
    const records = toFeedRecords(events, new Map())
    expect(records.find((r) => r.type === 'starBorn')?.extra?.z).toBeCloseTo(2.5, 6)
  })
})

describe('the bit-exact guard covers every saved column (L09-7)', () => {
  function banged(): Region {
    const region = createGameRegion(2, {})
    region.enqueue({ type: 'bang' })
    for (let s = 0; s < 600; s++) {
      region.step()
    }
    return region
  }

  test('zeroing metal, rot, rotAge or progenitor changes the full hash and leaves the pinned one alone', () => {
    const region = banged()
    const { bodies } = region
    bodies.metal[0] = 1
    bodies.rot[0] = 1
    bodies.rotAge[0] = 1
    bodies.progenitor[0] = 1
    const before = { pinned: bodyStateHash(bodies), full: fullStateHash(bodies) }
    for (const column of ['metal', 'rot', 'rotAge', 'progenitor'] as const) {
      const saved = bodies[column][0]
      bodies[column][0] = 0
      expect(bodyStateHash(bodies)).toBe(before.pinned)
      expect(fullStateHash(bodies)).not.toBe(before.full)
      bodies[column][0] = saved
    }
    expect(fullStateHash(bodies)).toBe(before.full)
  }, 120_000)

  test('a save round trip through importState keeps the full hash', () => {
    const region = banged()
    const copy = new Bodies(1)
    copy.importState(region.bodies.exportState())
    expect(fullStateHash(copy)).toBe(fullStateHash(region.bodies))
  }, 120_000)
})

describe('the star ledger stays bounded (L18-2)', () => {
  test('a hundred thousand births add no entries', () => {
    const region = handRegion(1)
    for (let i = 0; i < 100_000; i++) {
      noteBirth(region, 'grid', 12 + (i % 400), 0, 0)
    }
    const hist = birthMassHistOf(starLedger(region))
    expect(hist.n).toBe(100_000)
    expect(hist.bins.length).toBe(128)
    expect(JSON.stringify(starLedger(region)).length).toBeLessThan(5000)
    expect(starLedger(region).birthMasses).toBeUndefined()
  })

  test('the quantiles stay within a bin of the exact ones, and the largest is exact', () => {
    const masses = Array.from({ length: 5000 }, (_, i) => 12 + ((i * 7919) % 5000) / 20)
    const hist = emptyBirthMassHist()
    for (const m of masses) {
      addBirthMass(hist, m)
    }
    const sorted = [...masses].sort((a, b) => a - b)
    for (const q of [0.1, 0.5, 0.9]) {
      const exact = sorted[Math.floor(q * (sorted.length - 1))]
      expect(Math.abs(birthMassQuantile(hist, q) / exact - 1)).toBeLessThan(0.08)
    }
    expect(hist.max).toBe(Math.max(...masses))
  })

  test('a save with the old array folds it into the histogram once', () => {
    const region = handRegion(1)
    const ledger = starLedger(region)
    ledger.birthMasses = [12, 13, 40]
    noteBirth(region, 'grid', 12, 0, 0)
    expect(starLedger(region).birthMasses).toBeUndefined()
    expect(birthMassHistOf(starLedger(region)).n).toBe(4)
  })
})
