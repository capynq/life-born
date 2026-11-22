import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { decayedFeed, holeFeed, stellarSpinFeature } from '../src/features/stellarSpin'
import { Kind } from '../src/sim/bodies'
import { DAY_S, birthOmega, periodS } from '../src/systems/spin'

type Died = Extract<SimEvent, { type: 'starDied' }>

function spinRegion(seed: number): Region {
  const region = new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(stellarSpinFeature)
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 400
  return region
}

function remnantOf(mass: number): { region: Region; index: number } {
  const region = spinRegion(4)
  const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass })
  const star = region.bodies.indexOf(id)
  region.bodies.rot[star] = -birthOmega(mass, 0.5, 1)
  setFuel(region, id, 1)
  for (let s = 0; s < 60; s++) {
    region.step()
    const died = region.events.drain().find((e): e is Died => e.type === 'starDied')
    if (died !== undefined) {
      return { region, index: region.bodies.indexOf(died.remnantId) }
    }
  }
  throw new Error('the star did not die')
}

describe('the spin hooks in collapse and absorb (LB-77)', () => {
  test('a collapse gives the white dwarf its rotation from the progenitor, keeping the sense', () => {
    const { region, index } = remnantOf(10)
    const { bodies } = region
    expect(bodies.kind[index]).toBe(Kind.WhiteDwarf)
    expect(bodies.rot[index]).toBeLessThan(0)
    expect(periodS(bodies.rot[index]) / DAY_S).toBeGreaterThan(1)
    expect(periodS(bodies.rot[index]) / DAY_S).toBeLessThan(20)
    expect(bodies.rotAge[index]).toBeCloseTo(bodies.age[index], 1)
  })

  test('a supernova gives the neutron star a young pulsar period from the progenitor', () => {
    const { region, index } = remnantOf(40)
    const { bodies } = region
    expect(bodies.kind[index]).toBe(Kind.NeutronStar)
    expect(bodies.rot[index]).toBeLessThan(0)
    expect(periodS(bodies.rot[index])).toBeGreaterThan(0.0014)
    expect(periodS(bodies.rot[index])).toBeLessThanOrEqual(1)
  })

  test("a hole's meal through absorb feeds its disc", () => {
    const region = spinRegion(9)
    const holeId = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    region.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0, vy: 0.5, mass: 2.5 })
    for (let s = 0; s < 150 && decayedFeed(holeFeed(region), holeId, region.time) === 0; s++) {
      region.step()
    }
    expect(decayedFeed(holeFeed(region), holeId, region.time)).toBeGreaterThan(0)
  })

  test('a grown star eating through absorb is spun up and re-anchored', () => {
    const region = spinRegion(11)
    const starId = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const star = region.bodies.indexOf(starId)
    region.bodies.age[star] = 40
    region.bodies.rot[star] = birthOmega(12, 1, 1)
    const before = region.bodies.rot[star]
    for (let s = 0; s < 30; s++) {
      region.step()
    }
    region.addBody({ kind: Kind.Comet, x: 0.2, y: 0, mass: 0.5 })
    for (let s = 0; s < 150 && region.bodies.count > 1; s++) {
      region.step()
    }
    const after = region.bodies.indexOf(starId)
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.rot[after]).toBeGreaterThan(before)
    expect(region.bodies.rotAge[after]).toBeGreaterThan(40)
  })
})
