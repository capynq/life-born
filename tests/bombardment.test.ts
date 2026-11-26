import { describe, expect, test } from 'bun:test'
import { planetStateFor, lightOfLum } from '../src/systems/classify'
import {
  BIN_CAP,
  HEAVY_END_S,
  IMPACT_FLOOR,
  RESPONSE,
  YOUNG_AMPLITUDE,
  YOUNG_TAU,
  applyHit,
  effectiveSpec,
  expectedHitsPerBin,
  fluxFactor,
  foldBins,
  buildRow,
  hazardRow,
  impactsInBin,
  isBareNow,
  isWetNow,
  lifeTierOf,
  scratchImpacts,
  type BombardCursor,
} from '../src/systems/bombardment'
import { systemOfStar } from '../src/systems/seed'
import type { Composition, PlanetSpec, SystemSpec } from '../src/systems/types'

function planet(index: number, composition: Composition, x: number, massEarth: number, wet: boolean): PlanetSpec {
  return { name: `P${index}`, index, x, e: 0, omega: 0, m0: 0, period: 100, composition, massEarth, radiusEarth: 1, wet, moons: [] }
}

function system(planets: PlanetSpec[]): SystemSpec {
  return { designation: 'LB-TEST', planets, belts: [] }
}

const OLD = 1e6
const EARTH_X = 1 / 2.7

describe('impact schedule', () => {
  test('a bin is a pure function of seed, system, bin and birth time', () => {
    const row = buildRow(7, 11, system([planet(0, 'rocky', EARTH_X, 1, true), planet(1, 'icy', 2, 1, false)]))
    const a = scratchImpacts()
    const b = scratchImpacts()
    for (let bin = 0; bin < 400; bin++) {
      const na = impactsInBin(row, bin, 0, false, a)
      const nb = impactsInBin(row, bin, 0, false, b)
      expect(na).toBe(nb)
      for (let j = 0; j < na; j++) {
        expect(a[j]).toEqual(b[j])
      }
    }
  })

  test('the mean count over 10,000 bins follows the analytic floor and the tier 4 share is one in 25', () => {
    const row = buildRow(3, 5, system([planet(0, 'rocky', EARTH_X, 1, true), planet(1, 'rocky', 1.2, 1, true), planet(2, 'icy', 3, 1, false)]))
    const out = scratchImpacts()
    const bins = 400_000
    let total = 0
    let tier4 = 0
    let expected = 0
    for (let bin = 0; bin < bins; bin++) {
      const n = impactsInBin(row, OLD + bin, 0, false, out)
      total += n
      for (let j = 0; j < n; j++) {
        tier4 += out[j].tier === 4 ? 1 : 0
      }
    }
    expected = expectedHitsPerBin(row, OLD, 0) * bins
    expect(Math.abs(total - expected)).toBeLessThan(5 * Math.sqrt(expected))
    expect(Math.abs(tier4 / total - 0.04)).toBeLessThan(0.02)
  })

  test('the heavy era of one world adds up to about twelve and a half hits, ending near 360 game-s', () => {
    const row = buildRow(1, 2, system([planet(0, 'rocky', EARTH_X, 1, true)]))
    const form = row.forms[0]
    let sum = 0
    for (let bin = 0; bin < Math.ceil(form + HEAVY_END_S * 8); bin++) {
      sum += expectedHitsPerBin(row, bin, 0) - (bin + 0.5 < form ? 0 : IMPACT_FLOOR * row.weight[0])
    }
    expect(sum).toBeGreaterThan(11)
    expect(sum).toBeLessThan(14)
    expect(fluxFactor(HEAVY_END_S)).toBeLessThan(2.5)
    expect(fluxFactor(-1)).toBe(0)
    expect(fluxFactor(1e6)).toBe(1)
    expect(fluxFactor(0)).toBeCloseTo(1 + YOUNG_AMPLITUDE, 6)
    expect(fluxFactor(YOUNG_TAU)).toBeCloseTo(1 + YOUNG_AMPLITUDE / Math.E, 6)
  })

  test('a planet takes no hit before it forms', () => {
    const row = buildRow(1, 9, system([planet(0, 'rocky', EARTH_X, 1, true)]))
    const out = scratchImpacts()
    for (let bin = 0; bin < Math.floor(row.forms[0]) - 1; bin++) {
      expect(impactsInBin(row, bin, 0, false, out)).toBe(0)
    }
    expect(expectedHitsPerBin(row, 0, 0)).toBe(0)
  })

  test('giants, hot Jupiters and sub-Neptunes are never targets, and RESPONSE answers every composition', () => {
    const kinds: Composition[] = ['gasGiant', 'iceGiant', 'subNeptune', 'hotJupiter']
    const row = buildRow(2, 3, system(kinds.map((kind, i) => planet(i, kind, 0.5 + i, 20, false))))
    expect(row.planets).toHaveLength(0)
    const out = scratchImpacts()
    for (let bin = 0; bin < 2000; bin++) {
      expect(impactsInBin(row, bin, 0, true, out)).toBe(0)
    }
    expect(Object.keys(RESPONSE).sort()).toEqual(['gasGiant', 'hotJupiter', 'iceGiant', 'icy', 'rocky', 'subNeptune'])
    for (const kind of kinds) {
      expect(applyHit(0, planet(0, kind, 1, 20, true), 4, 0, 0)).toBe(0)
    }
  })

  test('a shower bin adds comets to the hit count and never changes the traits', () => {
    const spec = system([planet(0, 'rocky', EARTH_X, 1, true), planet(1, 'rocky', 1, 1, false)])
    const row = buildRow(4, 8, spec)
    const out = scratchImpacts()
    let calm = 0
    let storm = 0
    let showers = 0
    for (let bin = 0; bin < 60_000; bin++) {
      calm += impactsInBin(row, OLD + bin, 0, false, out)
      const n = impactsInBin(row, OLD + bin, 0, true, out)
      storm += n
      for (let j = 0; j < n; j++) {
        showers += out[j].shower ? 1 : 0
      }
    }
    expect(storm).toBeGreaterThan(calm * 2)
    expect(showers).toBeGreaterThan(calm)
    const a: BombardCursor = { bin: OLD, traits: 0 }
    const b: BombardCursor = { bin: OLD, traits: 0 }
    foldBins(row, 0, a, OLD + 60_000, Infinity, -1, 0, null, null)
    foldBins(row, 0, b, OLD + 60_000, Infinity, OLD + 30_000, 0, null, null)
    expect(b.traits).toBe(a.traits)
  })

  test('folding in staged chunks equals one fold, and a never-formed slot takes no hit', () => {
    const spec = system([planet(0, 'rocky', EARTH_X, 1, false), planet(1, 'rocky', 0.8, 0.3, true), planet(2, 'icy', 2, 1, true)])
    const row = buildRow(5, 21, spec)
    const whole: BombardCursor = { bin: 0, traits: 0 }
    foldBins(row, 0, whole, 3000, Infinity, -1, 0, null, null)
    const staged: BombardCursor = { bin: 0, traits: 0 }
    let steps = 0
    while (staged.bin < 3000) {
      steps += foldBins(row, 0, staged, 3000, 37, -1, 0, null, null)
    }
    expect(steps).toBe(3000)
    expect(staged).toEqual(whole)
    const hits: number[] = []
    const none: BombardCursor = { bin: 0, traits: 0 }
    foldBins(row, 0, none, 3000, Infinity, -1, 0b111, (p) => hits.push(p.index), null)
    expect(hits).toHaveLength(0)
    expect(none.traits).toBe(0)
    const only: BombardCursor = { bin: 0, traits: 0 }
    foldBins(row, 0, only, 3000, Infinity, -1, 0b101, (p) => hits.push(p.index), null)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((index) => index === 1)).toBe(true)
    expect(only.traits & 0b101).toBe(0)
    expect(only.traits & (0b101 << 8)).toBe(0)
  })

  test('a count never exceeds the cap per stream', () => {
    const row = buildRow(6, 1, system([planet(0, 'rocky', 0.05, 1, true)]))
    const out = scratchImpacts()
    for (let bin = 0; bin < 3000; bin++) {
      expect(impactsInBin(row, bin, 0, true, out)).toBeLessThanOrEqual(2 * BIN_CAP)
    }
  })
})

describe('what a hit does', () => {
  const dry = planet(0, 'rocky', EARTH_X, 1, false)
  const wet = planet(1, 'rocky', EARTH_X, 1, true)

  test('tier 3 brings water to a dry world of 0.2 Earth masses or more, with chance 0.03, and clears its bare bit', () => {
    expect(applyHit(0, dry, 3, 0.02, 1)).toBe(1)
    expect(applyHit(0, dry, 3, 0.04, 1)).toBe(0)
    expect(applyHit(0, planet(0, 'rocky', 1, 0.19, false), 3, 0, 1)).toBe(0)
    expect(applyHit(0, wet, 3, 0, 1)).toBe(0)
    const bareDry = 1 << 8
    expect(applyHit(bareDry, dry, 3, 0.01, 1)).toBe(1)
  })

  test('tier 3 wears the air of a world under 0.5 Earth masses with chance 0.03', () => {
    const small = planet(2, 'rocky', EARTH_X, 0.4, true)
    expect(applyHit(0, small, 3, 1, 0.029)).toBe(1 << 10)
    expect(applyHit(0, small, 3, 1, 0.031)).toBe(0)
    expect(applyHit(0, planet(2, 'rocky', EARTH_X, 0.5, true), 3, 1, 0)).toBe(0)
  })

  test('tier 4 takes the water of a world under 2.5 (0.6, 0.3 if icy) and the air of one under 1', () => {
    expect(applyHit(0, wet, 4, 0.59, 1)).toBe(1 << 1)
    expect(applyHit(0, wet, 4, 0.61, 1)).toBe(0)
    expect(applyHit(0, planet(1, 'rocky', 1, 2.5, true), 4, 0, 1)).toBe(0)
    const icy = planet(3, 'icy', 3, 1, true)
    expect(applyHit(0, icy, 4, 0.29, 0)).toBe(1 << 3)
    expect(applyHit(0, icy, 4, 0.31, 0)).toBe(0)
    const small = planet(4, 'rocky', EARTH_X, 0.9, false)
    expect(applyHit(0, small, 4, 1, 0.59)).toBe(1 << 12)
    expect(applyHit(0, planet(4, 'rocky', EARTH_X, 1.1, false), 4, 1, 0)).toBe(0)
  })

  test('a stripped world can be watered again: the flip bit toggles back', () => {
    const stripped = applyHit(0, wet, 4, 0, 1)
    expect(isWetNow(wet, stripped)).toBe(false)
    const back = applyHit(stripped, wet, 3, 0, 1)
    expect(isWetNow(wet, back)).toBe(true)
    expect(back).toBe(0)
  })

  test('the ice shell: an icy ocean world shrugs off tier 3 and takes tier 4 as tier 3', () => {
    expect(lifeTierOf(3, true)).toBe(0)
    expect(lifeTierOf(4, true)).toBe(3)
    expect(lifeTierOf(3, false)).toBe(3)
    expect(lifeTierOf(4, false)).toBe(4)
  })
})

describe('effective spec', () => {
  const base = system([planet(0, 'rocky', EARTH_X, 1, false), planet(1, 'rocky', 0.8, 1, true), planet(2, 'gasGiant', 3, 100, false)])

  test('zero traits and untouched planets keep their objects', () => {
    expect(effectiveSpec(base, 0, 0)).toBe(base)
    const one = effectiveSpec(base, 1, 0)
    expect(one).not.toBe(base)
    expect(one.planets[0].wet).toBe(true)
    expect(one.planets[1]).toBe(base.planets[1])
    expect(one.planets[2]).toBe(base.planets[2])
    expect(effectiveSpec(base, 1, 0)).toBe(one)
  })

  test('bits read as wet flips and bare worlds', () => {
    const spec = effectiveSpec(base, (1 << 1) | (1 << 8), 0)
    expect(spec.planets[0].bare).toBe(true)
    expect(spec.planets[0].wet).toBe(false)
    expect(spec.planets[1].wet).toBe(false)
    expect(isBareNow(base.planets[0], (1 << 1) | (1 << 8))).toBe(true)
    expect(effectiveSpec(base, 1 << 2, 0).planets[2]).toBe(base.planets[2])
  })

  test('classes follow: delivered water makes a temperate world, a stripped ocean a desert, a bare world barren or lava', () => {
    const light = lightOfLum(1)
    const dryZone = planet(0, 'rocky', EARTH_X, 1, false)
    const wetZone = planet(1, 'rocky', EARTH_X, 1, true)
    const spec = system([dryZone, wetZone])
    expect(planetStateFor(spec.planets[0], light).cls).toBe('desert')
    expect(planetStateFor(effectiveSpec(spec, 1, 0).planets[0], light).cls).toBe('temperate')
    expect(planetStateFor(spec.planets[1], light).cls).toBe('temperate')
    expect(planetStateFor(effectiveSpec(spec, 1 << 1, 0).planets[1], light).cls).toBe('desert')
    expect(planetStateFor(effectiveSpec(spec, 1 << 9, 0).planets[1], light).cls).toBe('barren')
    const hot = planet(0, 'rocky', 0.02, 1, false)
    expect(planetStateFor(effectiveSpec(system([hot]), 1 << 8, 0).planets[0], light).cls).toBe('lava')
  })

  test('the row cache is keyed by the world seed and the system, so a second universe never reads the first one\'s rows', () => {
    const a = hazardRow(1, 5)
    const b = hazardRow(2, 5)
    expect(a.seed).toBe(1)
    expect(b.seed).toBe(2)
    expect(a.key).not.toBe(b.key)
    expect(hazardRow(1, 5)).toBe(hazardRow(1, 5))
    expect(hazardRow(1, 5).key).toBe(a.key)
    expect(hazardRow(2, 5).forms).toEqual(buildRow(2, 5, systemOfStar(2, 5)).forms)
    for (let sysId = 0; sysId < 20_000; sysId++) {
      hazardRow(3, sysId)
    }
    expect(hazardRow(1, 5)).toEqual(a)
  })
})
