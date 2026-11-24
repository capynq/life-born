import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { hash32 } from '../src/sim/rng'
import { lightOfLum, planetStateFor } from '../src/systems/classify'
import { lostCause } from '../src/systems/lost'
import { PAIR_STAGE_CODE } from '../src/systems/binary'
import { pairDisplayOf, pairKeepsPlanet, type PairDisplay } from '../src/systems/pairDisplay'
import { systemOfStar } from '../src/systems/seed'
import { starLight } from '../src/systems/star'
import { EMPTY_SUMMARY, isHabitable, summarizeStar, summarizeSystem, type SystemSummary } from '../src/systems/habitability'
import type { SystemSpec } from '../src/systems/types'

const SEEDS = [1, 7, 4103374828]
const STARS_PER_SEED = 110
const STAGE_CODES = Object.values(PAIR_STAGE_CODE).filter((code) => code > 0)

function unit(seed: number, salt: number): number {
  return hash32(seed, salt) / 4294967296
}

function oldSummary(spec: SystemSpec, mass: number, mask: number, cut: number, pair: PairDisplay | null): SystemSummary {
  const light = pair === null ? starLight(mass) : lightOfLum(pair.lum)
  const centreAU = (light.hzInnerAU + light.hzOuterAU) / 2
  let planets = 0
  const worlds: { index: number; gap: number }[] = []
  for (let k = 0; k < spec.planets.length; k++) {
    if (lostCause(spec.planets[k], mask, cut) !== null || (pair !== null && !pairKeepsPlanet(pair, spec.planets[k]))) {
      continue
    }
    planets++
    const state = planetStateFor(spec.planets[k], light)
    if (state.inHabitableZone && (state.cls === 'ocean' || state.cls === 'temperate') && state.nightFrozen !== true) {
      worlds.push({ index: k, gap: Math.abs(state.aAU - centreAU) })
    }
  }
  if (planets === 0) {
    return EMPTY_SUMMARY
  }
  worlds.sort((a, b) => a.gap - b.gap || a.index - b.index)
  return { planets, habitable: worlds.length, bestIndex: worlds.length > 0 ? worlds[0].index : -1, worlds: worlds.map((w) => w.index) }
}

describe('habitability predicate matches the old page path', () => {
  test('summarizeStar and summarizeSystem agree on seeded systems, with and without companions and strips', () => {
    let compared = 0
    let withPair = 0
    let withStrip = 0
    let habitableTotal = 0
    for (const seed of SEEDS) {
      for (let id = 1; id <= STARS_PER_SEED; id++) {
        const spec = systemOfStar(seed, id)
        const mass = 4 + unit(seed, id) * 26
        const pairVariant = id % 3
        const pair =
          pairVariant === 0
            ? null
            : pairDisplayOf(
                seed,
                id,
                STAGE_CODES[id % STAGE_CODES.length],
                mass,
                1 + unit(seed, id + 1000) * 12,
                unit(seed, id + 2000) * 40,
              )
        const stripped = id % 4 === 0
        const mask = stripped ? hash32(seed, id + 3000) & 0x0000ffff : 0
        const cut = id % 5 === 0 ? unit(seed, id + 4000) * 0.5 : 0
        const expected = oldSummary(spec, mass, mask, cut, pair)
        const actual = summarizeStar(seed, id, mass, mask, cut, pair)
        expect(actual).toEqual(expected)
        expect(summarizeSystem(spec, mass, mask, cut, pair)).toEqual(expected)
        compared++
        if (pair !== null) {
          withPair++
        }
        if (mask !== 0 || cut !== 0) {
          withStrip++
        }
        habitableTotal += actual.habitable
      }
    }
    expect(compared).toBe(SEEDS.length * STARS_PER_SEED)
    expect(withPair).toBeGreaterThan(0)
    expect(withStrip).toBeGreaterThan(0)
    expect(habitableTotal).toBeGreaterThan(0)
  })

  test('the zone rule is the same two-class check the page used', () => {
    const states = [
      { inHabitableZone: true, cls: 'ocean' as const },
      { inHabitableZone: true, cls: 'temperate' as const },
      { inHabitableZone: true, cls: 'desert' as const },
      { inHabitableZone: false, cls: 'temperate' as const },
    ]
    expect(states.map((s) => isHabitable(s))).toEqual([true, true, false, false])
  })

  test('the predicate module is DOM-free and imports nothing from the page', () => {
    const source = readFileSync(new URL('../src/systems/habitability.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/from '\.\.\/(render|ui|app|worker|main)/)
    expect(source).not.toMatch(/document|window\./)
  })
})
