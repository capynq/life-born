import { describe, expect, test } from 'bun:test'
import { COSMIC, GAME_SIM, SMBH } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { capState, hotHalo, hotHeld, noteMergedHole, QUASAR_ID, quasarCensus, refusesMeal, ventSurplus } from '../src/features/blackHoleJets'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { smbhFeature, targetFor } from '../src/features/smbh'
import { Kind } from '../src/sim/bodies'
import { configUniverseDefaults } from '../src/save/boot'
import { universeKey } from '../src/save/format'
import { createGameRegion } from '../src/worker/simHost'

const HOLE_MASS = 200
const TARGET = targetFor(0)
const SURPLUS = HOLE_MASS - TARGET
const LEGACY_KEY = '2.e27414f3'
const LONG = 1e6

function makeRegion(quasar: boolean): Region {
  const region = new Region(7, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(smbhFeature)
  if (quasar) {
    region.state(QUASAR_ID, () => true)
  }
  return region
}

function setCap(region: Region, cap: number): void {
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: 2500, collisions: 0 })).cap = cap
}

function centralHole(region: Region, mass: number, x = 0, y = 0): number {
  const id = region.addBody({ kind: Kind.BlackHole, x, y, vx: 0, vy: 0, mass })
  capState(region).central[id] = true
  capState(region).targets[id] = TARGET
  return id
}

function totalMassOf(region: Region, kind?: number): number {
  let total = 0
  for (let i = 0; i < region.bodies.count; i++) {
    if (kind === undefined || region.bodies.kind[i] === kind) {
      total += region.bodies.mass[i]
    }
  }
  return total
}

function countOf(region: Region, kind: number): number {
  let n = 0
  for (let i = 0; i < region.bodies.count; i++) {
    if (region.bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

function windEvents(events: SimEvent[]): Extract<SimEvent, { type: 'quasarWind' }>[] {
  return events.flatMap((e) => (e.type === 'quasarWind' ? [e] : []))
}

function massOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)]
}

describe('quasar feedback', () => {
  test('a full hole blows its surplus into the hot halo: nothing is deleted and no body is spawned', () => {
    const region = makeRegion(true)
    setCap(region, 2500)
    const id = centralHole(region, HOLE_MASS)
    const before = totalMassOf(region)
    ventSurplus(region, id, 'census', 0)
    expect(massOf(region, id)).toBeCloseTo(TARGET, 9)
    expect(hotHeld(region)).toBeCloseTo(SURPLUS, 9)
    expect(totalMassOf(region) + hotHeld(region)).toBeCloseTo(before, 9)
    expect(region.bodies.count).toBe(1)
    expect(capState(region).ventedToVoid).toBe(0)
    expect(hotHalo(region).blown).toBeCloseTo(SURPLUS, 9)
  })

  test('the hot halo rains back as gas parcels far from the hole, within dust headroom, conserving mass', () => {
    const region = makeRegion(true)
    setCap(region, 5)
    const id = centralHole(region, HOLE_MASS)
    const before = totalMassOf(region)
    ventSurplus(region, id, 'census', 0)
    quasarCensus(region, LONG)
    expect(countOf(region, Kind.Dust)).toBe(5)
    expect(totalMassOf(region, Kind.Dust)).toBeCloseTo(5 * COSMIC.gasMass, 9)
    expect(totalMassOf(region) + hotHeld(region)).toBeCloseTo(before, 9)
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.Dust) {
        continue
      }
      const dx = bodies.x[i]
      const dy = bodies.y[i]
      expect(Math.hypot(dx, dy)).toBeCloseTo(SMBH.rainDistance, 6)
      expect(dx * bodies.vx[i] + dy * bodies.vy[i]).toBeLessThan(0)
    }
    setCap(region, 0)
    quasarCensus(region, LONG)
    expect(countOf(region, Kind.Dust)).toBe(5)
    setCap(region, 2500)
    quasarCensus(region, LONG)
    expect(countOf(region, Kind.Dust)).toBe(Math.floor(SURPLUS / COSMIC.gasMass))
    expect(totalMassOf(region) + hotHeld(region)).toBeCloseTo(before, 9)
    expect(hotHeld(region)).toBeLessThan(COSMIC.gasMass)
  })

  test('returned gas replaces inflow one parcel for one, and is a no-op without inflow', () => {
    const region = createGameRegion(7, { threads: 0, quasar: true, cosmos: false })
    setCap(region, 2500)
    const inflow = region.featureState.inflow as { accumulator: number }
    const id = centralHole(region, HOLE_MASS, 0, 0)
    ventSurplus(region, id, 'census', 0)
    const before = inflow.accumulator
    quasarCensus(region, LONG)
    expect(inflow.accumulator).toBe(before - Math.floor(SURPLUS / COSMIC.gasMass))

    const box = makeRegion(true)
    setCap(box, 2500)
    ventSurplus(box, centralHole(box, HOLE_MASS), 'census', 0)
    quasarCensus(box, LONG)
    expect(Object.hasOwn(box.featureState, 'inflow')).toBe(false)
  })

  test('a full hole still takes stars and gas, and a star it tears apart goes to the hot halo', () => {
    const region = makeRegion(true)
    setCap(region, 2500)
    const id = centralHole(region, TARGET)
    const star = region.addBody({ kind: Kind.Star, x: 1, y: 0, vx: 0, vy: 0, mass: 6 })
    const gas = region.addBody({ kind: Kind.Dust, x: 0, y: 1, vx: 0, vy: 0, mass: 2.5 })
    const { bodies } = region
    const hole = bodies.indexOf(id)
    expect(refusesMeal(region, hole, bodies.indexOf(star))).toBe(false)
    expect(refusesMeal(region, hole, bodies.indexOf(gas))).toBe(false)
    bodies.mass[hole] += 6
    ventSurplus(region, id, 'star', 6)
    expect(massOf(region, id)).toBeCloseTo(TARGET, 9)
    expect(hotHeld(region)).toBeCloseTo(6, 9)
    expect(capState(region).ventBy.star).toBeCloseTo(6, 9)
    expect(capState(region).ventedToVoid).toBe(0)
  })

  test('the hole lights up: quasarWind reports what it blew in the census window, then goes quiet', () => {
    const region = makeRegion(true)
    setCap(region, 0)
    const id = centralHole(region, HOLE_MASS)
    ventSurplus(region, id, 'census', 0)
    region.events.drain()
    quasarCensus(region, 2)
    const first = windEvents(region.events.drain())
    expect(first).toHaveLength(1)
    expect(first[0].holeId).toBe(id)
    expect(first[0].mass).toBeCloseTo(SURPLUS, 9)
    expect(first[0].meals).toBe(1)
    quasarCensus(region, 2)
    expect(windEvents(region.events.drain())).toHaveLength(0)
  })

  test('a hole merge carries the hot halo to the survivor', () => {
    const region = makeRegion(true)
    setCap(region, 0)
    const keep = centralHole(region, TARGET, 0, 0)
    const lost = centralHole(region, HOLE_MASS, 50, 0)
    ventSurplus(region, lost, 'census', 0)
    noteMergedHole(region, keep, lost, TARGET)
    expect(hotHalo(region).held[keep]).toBeCloseTo(SURPLUS, 9)
    expect(hotHalo(region).held[lost]).toBeUndefined()
  })

  test('vent stays the default and the universe is unchanged', () => {
    expect(SMBH.fullRule).toBe('vent')
    const defaults = configUniverseDefaults()
    const legacy = { ...defaults, cosmos: false }
    expect(defaults.quasar).toBe(false)
    expect(universeKey(2, legacy)).toBe(LEGACY_KEY)
    expect(universeKey(2, { ...legacy, quasar: true })).not.toBe(LEGACY_KEY)

    const region = makeRegion(false)
    setCap(region, 2500)
    const id = centralHole(region, HOLE_MASS)
    const star = region.addBody({ kind: Kind.Star, x: 1, y: 0, vx: 0, vy: 0, mass: 6 })
    ventSurplus(region, id, 'census', 0)
    expect(massOf(region, id)).toBe(TARGET)
    expect(capState(region).ventedToVoid).toBeCloseTo(SURPLUS, 9)
    expect(refusesMeal(region, region.bodies.indexOf(id), region.bodies.indexOf(star))).toBe(false)
    expect(hotHeld(region)).toBe(0)
    expect(windEvents(region.events.drain())).toHaveLength(0)
    expect(Object.hasOwn(region.featureState, QUASAR_ID)).toBe(false)
    expect(Object.hasOwn(region.featureState, 'quasarHotHalo')).toBe(false)

    expect(Object.hasOwn(createGameRegion(7, { threads: 0, cosmos: false }).featureState, QUASAR_ID)).toBe(false)
    expect(createGameRegion(7, { threads: 0, quasar: true, cosmos: false }).featureState[QUASAR_ID]).toBe(true)
  })
})
