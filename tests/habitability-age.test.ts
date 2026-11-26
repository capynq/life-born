import { describe, expect, test } from 'bun:test'
import { lifetimeOf } from '../src/features/stellarEvolution'
import { Flag, Kind } from '../src/sim/bodies'
import { hash32 } from '../src/sim/rng'
import { lightOfLum, planetStateFor } from '../src/systems/classify'
import { PAIR_STAGE_CODE } from '../src/systems/binary'
import { ageHost, hostLight, hostTimeOf, isHabitable, summarizeSystem, type HostTime, type SystemSummary } from '../src/systems/habitability'
import { habitableUntil } from '../src/systems/life'
import { lifetimeOfMass } from '../src/systems/star'
import { lostCause } from '../src/systems/lost'
import { pairDisplayOf, pairKeepsPlanet, type PairDisplay } from '../src/systems/pairDisplay'
import { systemOfStar } from '../src/systems/seed'
import { starLight } from '../src/systems/star'
import type { SystemSpec } from '../src/systems/types'

const SEEDS = [1, 7]
const STAR_IDS = 120
const AGES = [0, 900, 1800, 2500]
const STAGE_CODES = Object.values(PAIR_STAGE_CODE).filter((code) => code > 0)
const SUN_GAME_MASS = 12
const SUN_FUEL_NOW = 4.6 / 10

function unit(seed: number, salt: number): number {
  return hash32(seed, salt) / 4294967296
}

function mainSequence(ageSeconds: number): HostTime {
  return { ageSeconds, kind: Kind.Star, giant: false }
}

function directSummary(spec: SystemSpec, host: HostTime, mass: number, mask: number, cut: number, pair: PairDisplay | null): SystemSummary {
  let lum = starLight(mass).lum
  if (pair !== null) {
    const withB = pair.stage !== 'single' && pair.regime === 'close' && pair.mB > 0
    if (pair.stage === 'wdStar' || pair.stage === 'accreting') {
      lum = withB ? starLight(pair.mA).lum + hostLight(pair.mB, host) : starLight(pair.mA).lum
    } else {
      lum = withB ? hostLight(pair.mA, host) + starLight(pair.mB).lum : hostLight(pair.mA, host)
    }
  } else {
    lum = hostLight(mass, host)
  }
  const light = lightOfLum(lum)
  const centreAU = (light.hzInnerAU + light.hzOuterAU) / 2
  let planets = 0
  const worlds: { index: number; gap: number }[] = []
  for (let k = 0; k < spec.planets.length; k++) {
    if (lostCause(spec.planets[k], mask, cut) !== null || (pair !== null && !pairKeepsPlanet(pair, spec.planets[k]))) {
      continue
    }
    planets++
    const state = planetStateFor(spec.planets[k], light)
    if (isHabitable(state)) {
      worlds.push({ index: k, gap: Math.abs(state.aAU - centreAU) })
    }
  }
  if (planets === 0) {
    return { planets: 0, habitable: 0, bestIndex: -1 }
  }
  worlds.sort((a, b) => a.gap - b.gap || a.index - b.index)
  return { planets, habitable: worlds.length, bestIndex: worlds.length > 0 ? worlds[0].index : -1, worlds: worlds.map((w) => w.index) }
}

describe('host light ages', () => {
  test('the lifetime rule equals the sim lifetimeOf over a mass sweep', () => {
    for (let m = 0.5; m <= 720; m *= 1.07) {
      expect(lifetimeOfMass(m)).toBe(lifetimeOf(m))
    }
  })

  test('at age zero the light and the ageing transform are exact identities', () => {
    for (let m = 1; m <= 800; m += 13) {
      expect(hostLight(m, mainSequence(0))).toBe(starLight(m).lum)
      const pairless = { mass: m, pair: null }
      expect(ageHost(m, null, mainSequence(0))).toEqual(pairless)
      expect(ageHost(m, null, undefined)).toEqual(pairless)
    }
    const pair = pairDisplayOf(SEEDS[0], 3, 1, 20, 6, 10)
    expect(pair).not.toBeNull()
    expect(ageHost(20, pair, mainSequence(0)).pair).toBe(pair)
  })

  test('a sun-like star is about 43 per cent brighter at its present age than at birth', () => {
    const ratio = hostLight(SUN_GAME_MASS, mainSequence(SUN_FUEL_NOW * lifetimeOfMass(SUN_GAME_MASS))) / starLight(SUN_GAME_MASS).lum
    expect(ratio).toBeCloseTo(1 + 0.93 * SUN_FUEL_NOW, 9)
    expect(ratio).toBeGreaterThan(1.4)
    expect(ratio).toBeLessThan(1.46)
  })

  test('the main-sequence brightening rises with age', () => {
    const life = lifetimeOfMass(SUN_GAME_MASS)
    const samples = [0.1, 0.3, 0.5, 0.7, 0.89].map((f) => hostLight(SUN_GAME_MASS, mainSequence(f * life)))
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i]).toBeGreaterThan(samples[i - 1])
    }
  })

  test('a giant is much brighter than the same star on the main sequence', () => {
    const life = lifetimeOfMass(SUN_GAME_MASS)
    const turnoff = hostLight(SUN_GAME_MASS, mainSequence(0.9 * life))
    const giant = hostLight(SUN_GAME_MASS, { ageSeconds: 0.98 * life, kind: Kind.Star, giant: true })
    expect(giant).toBeGreaterThan(10 * turnoff)
  })

  test('a white dwarf fades over time', () => {
    const wd = (age: number) => hostLight(SUN_GAME_MASS, { ageSeconds: age, kind: Kind.WhiteDwarf, giant: false })
    const ages = [0, 100, 400, 1600, 6400]
    for (let i = 1; i < ages.length; i++) {
      expect(wd(ages[i])).toBeLessThan(wd(ages[i - 1]))
    }
  })

  test('host time reads age and the giant flag from frame columns, and defaults to age zero', () => {
    const flags = [0, Flag.Giant]
    expect(hostTimeOf({ kind: [Kind.Star, Kind.Star], age: [5, 9], flags }, 1)).toEqual({ ageSeconds: 9, kind: Kind.Star, giant: true })
    expect(hostTimeOf({ kind: [Kind.Star] }, 0)).toEqual({ ageSeconds: 0, kind: Kind.Star, giant: false })
  })

  test('the aged-mass route gives the same worlds as a direct light reference over seeded systems', () => {
    let compared = 0
    let flipped = 0
    for (const seed of SEEDS) {
      for (let id = 1; id <= STAR_IDS; id++) {
        const spec = systemOfStar(seed, id)
        const mass = 4 + unit(seed, id) * 26
        const pair =
          id % 3 === 0
            ? null
            : pairDisplayOf(seed, id, STAGE_CODES[id % STAGE_CODES.length], mass, 1 + unit(seed, id + 1000) * 12, unit(seed, id + 2000) * 40)
        const mask = id % 4 === 0 ? hash32(seed, id + 3000) & 0x0000ffff : 0
        const cut = id % 5 === 0 ? unit(seed, id + 4000) * 0.5 : 0
        const giant = id % 7 === 0
        let previous: SystemSummary | null = null
        for (const age of AGES) {
          const host: HostTime = { ageSeconds: age * (0.5 + unit(seed, id + 5000)), kind: Kind.Star, giant }
          const aged = ageHost(mass, pair, host)
          const via = summarizeSystem(spec, aged.mass, mask, cut, aged.pair)
          const direct = directSummary(spec, host, mass, mask, cut, pair)
          expect(via).toEqual(direct)
          if (previous !== null && previous.habitable !== via.habitable) {
            flipped++
          }
          previous = via
          compared++
        }
      }
    }
    expect(compared).toBe(SEEDS.length * STAR_IDS * AGES.length)
    expect(flipped).toBeGreaterThan(0)
  })

  test('a pair whose A has died ages its living B: a close pair adds B\'s aged light to A\'s, and B\'s giant phase leaves a wide pair\'s light alone', () => {
    const core = 7
    const living = 10
    const giant: HostTime = { ageSeconds: 0.95 * lifetimeOfMass(living), kind: Kind.Star, giant: true }
    const pairs = Array.from({ length: 400 }, (_, id) => pairDisplayOf(SEEDS[0], id + 1, PAIR_STAGE_CODE.wdStar, core, living, 5) as PairDisplay)
    const close = pairs.find((p) => p.regime === 'close') as PairDisplay
    const wide = pairs.find((p) => p.regime !== 'close') as PairDisplay
    const aged = ageHost(core + living, close, giant).pair as PairDisplay
    expect(aged.lum).toBe(starLight(core).lum + hostLight(living, giant))
    expect(aged.lum).toBeGreaterThan(10 * close.lum)
    expect((ageHost(core + living, wide, giant).pair as PairDisplay).lum).toBe(wide.lum)
  })

  test('the light-curve forecast runs to the end of the living star\'s life', () => {
    const core = 7
    const living = 10
    const pair = pairDisplayOf(SEEDS[0], 2, PAIR_STAGE_CODE.wdStar, core, living, 5) as PairDisplay
    const planet = systemOfStar(SEEDS[0], 2).planets[0]
    const age = 0.2 * lifetimeOfMass(living)
    const span = habitableUntil(planet, { mass: core + living, pair, kind: Kind.Star, ageSeconds: age }, 0, { mask: 0xffffffff, cut: 0, forming: 0, traits: 0, climate: 0 })
    expect(span).toBe(lifetimeOfMass(living) - age)
    expect(lifetimeOfMass(core)).toBeGreaterThan(lifetimeOfMass(living))
  })
})
