import { describe, expect, test } from 'bun:test'
import { HabitabilityCache, summarizeStar, summarizeSystem } from '../src/render/planetOverlay'
import { Kind } from '../src/sim/bodies'
import { effectiveSpec, hostBornAt, hostHit, hostTraits, starLight } from '../src/systems'
import { planetState } from '../src/systems/classify'
import type { PlanetSpec, SystemSpec } from '../src/systems/types'
import { impactNote } from '../src/ui/impactNotes'
import { PLANET_CLASS_LABEL, planetCardLines } from '../src/ui/describePlanet'
import { systemHistory } from '../src/ui/systemHistory'
import { SimHost } from '../src/worker/simHost'

const SUN_MASS = 12
const light = starLight(SUN_MASS)
const ZONE_X = (light.hzInnerX + light.hzOuterX) / 2

function planet(overrides: Partial<PlanetSpec>): PlanetSpec {
  return { name: 'T b', index: 0, x: ZONE_X, e: 0, omega: 0, m0: 0, period: 100, composition: 'rocky', massEarth: 1, radiusEarth: 1, wet: true, moons: [], ...overrides }
}

function system(planets: PlanetSpec[]): SystemSpec {
  return { designation: 'T', planets, belts: [] }
}

describe('the effective spec on the page', () => {
  test('a stripped ocean world leaves the habitable count, a delivered dry world joins it, a bare world leaves it', () => {
    const base = system([planet({ index: 0 }), planet({ index: 1, wet: false, x: ZONE_X * 1.02 })])
    expect(summarizeSystem(base, SUN_MASS).habitable).toBe(1)
    expect(summarizeSystem(effectiveSpec(base, 0b01, 0), SUN_MASS).habitable).toBe(0)
    expect(summarizeSystem(effectiveSpec(base, 0b10, 0), SUN_MASS).habitable).toBe(2)
    expect(summarizeSystem(effectiveSpec(base, 1 << 8, 0), SUN_MASS).habitable).toBe(0)
    expect(planetState(effectiveSpec(base, 1 << 8, 0).planets[0], SUN_MASS).cls).toBe('barren')
  })

  test('summarizeStar reads the traits and the habitability cache summarises again when they change', () => {
    const seed = 3
    let sysId = 1
    while (summarizeStar(seed, sysId, SUN_MASS).habitable === 0) {
      sysId++
    }
    const worlds = summarizeStar(seed, sysId, SUN_MASS).worlds ?? []
    const stripped = summarizeStar(seed, sysId, SUN_MASS, 0, 0, null, 0, 1 << worlds[0])
    expect(stripped.habitable).toBeLessThanOrEqual(worlds.length)
    const calls: number[] = []
    const cache = new HabitabilityCache((_id, mass, sys, mask, cut, pair, forming, traits) => {
      calls.push(traits)
      return summarizeStar(seed, sys, mass, mask, cut, pair, forming, traits)
    })
    const frame = {
      count: 1,
      kind: Uint8Array.of(Kind.Star),
      id: Uint32Array.of(sysId),
      mass: Float32Array.of(SUN_MASS),
      x: Float64Array.of(0),
      y: Float64Array.of(0),
      sysId: Int32Array.of(sysId),
      sysTraits: Uint16Array.of(0),
    }
    cache.refresh(frame, 0, true)
    cache.refresh(frame, 1, true)
    frame.sysTraits[0] = 1 << worlds[0]
    cache.refresh(frame, 2, true)
    expect(calls).toEqual([0, 1 << worlds[0]])
  })

  test('a frame from the sim carries the three columns, and the readers take them', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    const { frame } = host.tick(1000 / 60)
    expect(frame.sysTraits).toBeInstanceOf(Uint16Array)
    expect(frame.sysHit).toBeInstanceOf(Uint32Array)
    expect(frame.sysBornAt).toBeInstanceOf(Float32Array)
    expect(hostTraits(frame, 0)).toBe(0)
    expect(hostHit(frame, 0)).toBe(0)
    expect(hostBornAt({ id: [1] }, 0)).toBe(-1)
    expect(hostBornAt({ id: [1], sysBornAt: [4.5] }, 0)).toBe(4.5)
    expect(hostTraits({ id: [1] }, 0)).toBe(0)
  })
})

describe('the card words', () => {
  const base = planet({ wet: false })

  test('a world is told by how it differs from its spec', () => {
    expect(impactNote(base, planet({ wet: true }))).toBe('oceans delivered by impacts')
    expect(impactNote(planet({ wet: true }), planet({ wet: false }))).toBe('oceans stripped by an impact')
    expect(impactNote(base, { ...base, bare: true })).toBe('air worn away by impacts')
    expect(impactNote(base, base)).toBeUndefined()
    expect(impactNote(base, planet({ wet: true }), 'lava', 'lava')).toBeUndefined()
    expect(impactNote(base, planet({ wet: true }), 'desert', 'temperate')).toBe('oceans delivered by impacts')
    const st = planetState(planet({ wet: true }), SUN_MASS)
    expect(planetCardLines(planet({ wet: true }), st, 'T').impact).toBeUndefined()
    expect(planetCardLines(planet({ wet: true }), st, 'T', undefined, SUN_MASS, 'oceans delivered by impacts').impact).toBe('OCEANS DELIVERED BY IMPACTS')
    expect(PLANET_CLASS_LABEL.barren).toBe('BARREN WORLD')
  })

  test('the system line gains the heavy era of a young system and the age of the last ocean-boiling impact', () => {
    const rocky = [planet({ index: 0 }), planet({ index: 1, x: 1.1 })]
    const input = { worldSeed: 1, sysId: 5, planets: rocky, lost: 0 }
    expect(systemHistory(input)).not.toContain('bombardment')
    const young = systemHistory({ ...input, impacts: { time: 200, bornAt: 100, hit: 0 } })
    expect(young).toContain('heavy bombardment, ends in about')
    expect(young).not.toContain('last ocean-boiling impact')
    const aged = systemHistory({ ...input, impacts: { time: 5000, bornAt: 100, hit: (4000 + 1) * 16 } })
    expect(aged).not.toContain('heavy bombardment')
    expect(aged).toContain('last ocean-boiling impact')
    expect(aged).toContain('ago')
    const giants = systemHistory({ ...input, planets: [planet({ composition: 'gasGiant', massEarth: 100 })], impacts: { time: 200, bornAt: 100, hit: 0 } })
    expect(giants).not.toContain('bombardment')
  })
})
