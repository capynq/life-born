import { HAND } from '../config'
import { hash32 } from '../sim/rng'
import { cappedSpec } from './ceiling'
import { AU_PER_X, BARREN_MASS } from './constants'
import { formsAt } from './formation'
import { starSystemSeed, systemOfStar } from './seed'
import type { Composition, PlanetSpec, SystemSpec } from './types'

/* One pure schedule of ocean-boiling impacts (tier 3, an impactor of 100 km and up) and sterilising ones (tier 4, 500 km and up), per rocky or icy planet and per bin of one game second (2.78 Myr, the length of a comet shower). Every draw is hash32(seed, sysId, bin, salt): no history list, no Rng stream, no clock. The sim folds it into two bits per slot and the page only reads the bits. */
export const BIN_S = 1
export const IMPACT_FLOOR = 2.3e-4
export const YOUNG_AMPLITUDE = 1000
export const YOUNG_TAU = 54
export const TIER4_SHARE = 0.04
export const SHOWER_FACTOR = 3
export const HEAVY_END_S = 360
export const BIN_CAP = 4
export const TRAIT_SLOTS = 8

/* The decay is dropped once it falls under a thousandth of the floor, so an old world costs no exp(). */
const YOUNG_END_S = YOUNG_TAU * Math.log(YOUNG_AMPLITUDE * 1000)
const FOCUS_MIN = 0.5
const FOCUS_MAX = 2
const UINT32_SCALE = 1 / 4294967296
const SALT_COUNT = 0x62636e74
const SALT_PICK = 0x6270636b
const SALT_TIER = 0x62747972
const SALT_WATER = 0x62776174
const SALT_BARE = 0x62626172
const SALT_SHOWER_COUNT = 0x62736e74
const SALT_SHOWER_PICK = 0x62737069
const SALT_SHOWER_TIER = 0x62737472
const WATER_GAIN_CHANCE = 0.03
const WATER_GAIN_MASS = BARREN_MASS
const BARE_MASS_T3 = 0.5
const BARE_CHANCE_T3 = 0.03
const BARE_MASS_T4 = 1
const BARE_CHANCE_T4 = 0.6
const STRIP_MASS_T4 = 2.5

export type ImpactTier = 3 | 4

export interface Response {
  target: boolean
  delivers: boolean
  erodes: boolean
  stripChance: number
}

const UNTOUCHED: Response = { target: false, delivers: false, erodes: false, stripChance: 0 }

/* What an impact does to each kind of world, keyed by what the world is made of so the type check asks every new composition for an answer. Giants, hot Jupiters and sub-Neptunes are never hit: a thick envelope takes the blow. */
export const RESPONSE: Record<Composition, Response> = {
  rocky: { target: true, delivers: true, erodes: true, stripChance: 0.6 },
  icy: { target: true, delivers: true, erodes: false, stripChance: 0.3 },
  gasGiant: UNTOUCHED,
  iceGiant: UNTOUCHED,
  subNeptune: UNTOUCHED,
  hotJupiter: UNTOUCHED,
}

export interface HazardRow {
  seed: number
  sysId: number
  key: number
  planets: readonly PlanetSpec[]
  weight: readonly number[]
  forms: readonly number[]
}

export interface Impact {
  slot: number
  tier: ImpactTier
  shower: boolean
  uWater: number
  uBare: number
}

export interface BombardCursor {
  bin: number
  traits: number
}

export type HitHandler = (planet: PlanetSpec, tier: ImpactTier, bin: number, shower: boolean) => void

/* LB-8's shield on one slot: [slot, fromBin, untilBin, blocked, spared]. It covers the half-open window fromBin <= bin < untilBin (inShieldWindow). */
export type ShieldRow = readonly [slot: number, fromBin: number, untilBin: number, blocked: number, spared: number]

/* A host's shield rows for one fold, and who hears each hit they turn away. */
export interface ShieldFold {
  rows: readonly ShieldRow[]
  onBlocked: HitHandler | null
}

const ROW_CAP = 8192
const rows = new Map<number, HazardRow>()

export function focusWeight(planet: PlanetSpec): number {
  const orbitAU = planet.x * AU_PER_X
  return Math.min(FOCUS_MAX, Math.max(FOCUS_MIN, Math.sqrt(1 / orbitAU)))
}

/* The targets of one star, with the weight each orbit gets from the star's focusing and the game second after birth at which each forms. Built from the spec alone, so a test may hand in a made-up system. */
export function buildRow(worldSeed: number, sysId: number, spec: SystemSpec): HazardRow {
  const planets = spec.planets.filter((planet) => RESPONSE[planet.composition].target && planet.index < TRAIT_SLOTS)
  return {
    seed: worldSeed,
    sysId,
    key: hash32(worldSeed, sysId),
    planets,
    weight: planets.map(focusWeight),
    forms: planets.map((planet) => formsAt(worldSeed, sysId, planet)),
  }
}

/* The row of a star of the universe with this world seed. Kept per system seed and checked against both the world seed and the system id, capped like specMemo; a row from another universe, or from a colliding hash, is rebuilt and replaced. */
export function hazardRow(worldSeed: number, sysId: number): HazardRow {
  const mapKey = starSystemSeed(worldSeed, sysId) >>> 0
  const hit = rows.get(mapKey)
  if (hit !== undefined && hit.seed === worldSeed && hit.sysId === sysId) {
    return hit
  }
  if (rows.size >= ROW_CAP) {
    rows.clear()
  }
  const row = buildRow(worldSeed, sysId, systemOfStar(worldSeed, sysId))
  rows.set(mapKey, row)
  return row
}

export function fluxFactor(age: number): number {
  if (age < 0) {
    return 0
  }
  return age >= YOUNG_END_S ? 1 : 1 + YOUNG_AMPLITUDE * Math.exp(-age / YOUNG_TAU)
}

export function expectedHitsPerBin(row: HazardRow, bin: number, bornAt: number): number {
  const t = bin + BIN_S / 2 - bornAt
  let sum = 0
  for (let k = 0; k < row.planets.length; k++) {
    sum += IMPACT_FLOOR * row.weight[k] * fluxFactor(t - row.forms[k])
  }
  return sum
}

function unit(h: number, salt: number): number {
  return hash32(h, salt) * UINT32_SCALE
}

function countOf(u: number, mean: number): number {
  let p = Math.exp(-mean)
  let cdf = p
  let n = 0
  while (u >= cdf && n < BIN_CAP) {
    n++
    p *= mean / n
    cdf += p
  }
  return n
}

function pickSlot(row: HazardRow, u: number, weightOf: (k: number) => number, total: number): number {
  let roll = u * total
  for (let k = 0; k < row.planets.length; k++) {
    roll -= weightOf(k)
    if (roll < 0) {
      return k
    }
  }
  return row.planets.length - 1
}

const mus = new Float64Array(TRAIT_SLOTS)
const muOf = (k: number): number => mus[k]

export function scratchImpacts(): Impact[] {
  return Array.from({ length: 2 * BIN_CAP }, () => ({ slot: 0, tier: 3 as ImpactTier, shower: false, uWater: 0, uBare: 0 }))
}

const scratch = scratchImpacts()

/* The hits of one bin: the base stream, whose means follow each planet's own age, and in a shower bin one more stream of comets with the extra mean (SHOWER_FACTOR - 1) times the floor. Counts are Poisson by inverse CDF from one hash and capped. The result fills `out` and gives its length. */
export function impactsInBin(row: HazardRow, bin: number, bornAt: number, shower: boolean, out: Impact[] = scratch): number {
  const h = hash32(row.key, bin)
  const t = bin + BIN_S / 2 - bornAt
  let mean = 0
  let formedWeight = 0
  for (let k = 0; k < row.planets.length; k++) {
    const age = t - row.forms[k]
    if (age >= 0) {
      mus[k] = IMPACT_FLOOR * row.weight[k] * fluxFactor(age)
      formedWeight += row.weight[k]
    } else {
      mus[k] = 0
    }
    mean += mus[k]
  }
  const u = unit(h, SALT_COUNT)
  let n = 0
  if (u >= 1 - mean && mean > 0) {
    const count = countOf(u, mean)
    for (let j = 0; j < count; j++) {
      const hj = hash32(h, j)
      const slot = pickSlot(row, unit(hj, SALT_PICK), muOf, mean)
      fill(out[n++], row.planets[slot].index, unit(hj, SALT_TIER) < TIER4_SHARE ? 4 : 3, false, hj)
    }
  }
  if (shower && formedWeight > 0) {
    const showerMean = (SHOWER_FACTOR - 1) * IMPACT_FLOOR * formedWeight
    const count = countOf(unit(h, SALT_SHOWER_COUNT), showerMean)
    const formedWeightOf = (k: number): number => (mus[k] > 0 ? row.weight[k] : 0)
    for (let j = 0; j < count; j++) {
      const hj = hash32(h, j + BIN_CAP)
      const slot = pickSlot(row, unit(hj, SALT_SHOWER_PICK), formedWeightOf, formedWeight)
      fill(out[n++], row.planets[slot].index, unit(hj, SALT_SHOWER_TIER) < TIER4_SHARE ? 4 : 3, true, hj)
    }
  }
  return n
}

function fill(into: Impact, slot: number, tier: ImpactTier, shower: boolean, hj: number): void {
  into.slot = slot
  into.tier = tier
  into.shower = shower
  into.uWater = unit(hj, SALT_WATER)
  into.uBare = unit(hj, SALT_BARE)
}

export function isWetNow(planet: PlanetSpec, traits: number): boolean {
  return planet.wet !== (((traits >>> planet.index) & 1) !== 0)
}

export function isBareNow(planet: PlanetSpec, traits: number): boolean {
  return ((traits >>> (TRAIT_SLOTS + planet.index)) & 1) !== 0
}

/* A base hit on one world. Tier 3 may bring water to a dry world of 0.2 Earth masses or more (which also restores its air) and may wear a small world's air away; tier 4 may take the water of a world under 2.5 and the air of one under 1. The two bits per slot are traits: low byte, the wet state flipped from the spec; high byte, the air gone. */
export function applyHit(traits: number, planet: PlanetSpec, tier: ImpactTier, uWater: number, uBare: number): number {
  const response = RESPONSE[planet.composition]
  if (!response.target || planet.index >= TRAIT_SLOTS) {
    return traits
  }
  const wetBit = 1 << planet.index
  const bareBit = 1 << (TRAIT_SLOTS + planet.index)
  let next = traits
  const mass = planet.massEarth
  if (response.erodes && (next & bareBit) === 0) {
    const worn = tier === 3 ? mass < BARE_MASS_T3 && uBare < BARE_CHANCE_T3 : mass < BARE_MASS_T4 && uBare < BARE_CHANCE_T4
    if (worn) {
      next |= bareBit
    }
  }
  const wet = isWetNow(planet, next)
  if (tier === 4 && wet && mass < STRIP_MASS_T4 && uWater < response.stripChance) {
    next ^= wetBit
  } else if (tier === 3 && !wet && response.delivers && mass >= WATER_GAIN_MASS && uWater < WATER_GAIN_CHANCE) {
    next ^= wetBit
    next &= ~bareBit
  }
  return next
}

export function inShieldWindow(fromBin: number, untilBin: number, bin: number): boolean {
  return bin >= fromBin && bin < untilBin
}

export function shielded(rows: readonly ShieldRow[], slot: number, bin: number): boolean {
  for (const row of rows) {
    if (row[0] === slot && inShieldWindow(row[1], row[2], bin)) {
      return true
    }
  }
  return false
}

/* Steps `cursor` over the closed bins before `toBin`, at most `budget` of them, folding every base hit into its traits. `never` marks slots that did not form for this star; a hit on one is dropped. `onHit` hears every hit that lands on a formed target, shower hits included (they leave the traits alone), before it is applied, so `cursor.traits` still holds the world as the impact found it. A hit on a slot inside one of `shields`' windows is turned away: `onHit` does not hear it and the traits keep it out, and `shields.onBlocked` hears it instead. Returns the bins stepped. */
export function foldBins(row: HazardRow, bornAt: number, cursor: BombardCursor, toBin: number, budget: number, showerBin: number, never: number, onHit: HitHandler | null, shields: ShieldFold | null): number {
  let steps = 0
  while (cursor.bin < toBin && steps < budget) {
    const bin = cursor.bin
    const n = impactsInBin(row, bin, bornAt, bin === showerBin)
    for (let j = 0; j < n; j++) {
      const impact = scratch[j]
      const planet = row.planets.find((candidate) => candidate.index === impact.slot)
      if (planet === undefined || ((never >>> planet.index) & 1) !== 0) {
        continue
      }
      if (shields !== null && shielded(shields.rows, planet.index, bin)) {
        if (shields.onBlocked !== null) {
          shields.onBlocked(planet, impact.tier, bin, impact.shower)
        }
        continue
      }
      if (onHit !== null) {
        onHit(planet, impact.tier, bin, impact.shower)
      }
      if (!impact.shower) {
        cursor.traits = applyHit(cursor.traits, planet, impact.tier, impact.uWater, impact.uBare)
      }
    }
    cursor.bin++
    steps++
  }
  return steps
}

/* LB-8's climate word: one signed nibble per trait slot, k from -HAND.climateSteps (cooler) to +HAND.climateSteps (warmer), packed unsigned into 32 bits. Step k scales the light the world takes in by climateFlux^-k; the shares are built by multiplication, so every engine reads the same numbers. */
const CLIMATE_BITS = 4
const CLIMATE_KEY = 65536
const STEP_FLUX = ((f: number): readonly number[] => [f * f, f, 1, 1 / f, 1 / (f * f)])(HAND.climateFlux)

export function climateStep(climate: number, slot: number): number {
  const n = (climate >>> (CLIMATE_BITS * slot)) & 0xf
  return n >= 8 ? n - 16 : n
}

export function withClimateStep(climate: number, slot: number, k: number): number {
  const shift = CLIMATE_BITS * slot
  return ((climate & ~(0xf << shift)) | ((k & 0xf) << shift)) >>> 0
}

export function fluxOfStep(k: number): number {
  const steps = HAND.climateSteps
  return STEP_FLUX[Math.max(-steps, Math.min(steps, k)) + steps]
}

const effective = new WeakMap<SystemSpec, Map<number, SystemSpec>>()

export function effectivePlanet(planet: PlanetSpec, traits: number, climate: number): PlanetSpec {
  if (planet.index >= TRAIT_SLOTS || RESPONSE[planet.composition].target === false) {
    return planet
  }
  const wet = isWetNow(planet, traits)
  const bare = isBareNow(planet, traits)
  const k = climate === 0 ? 0 : climateStep(climate, planet.index)
  if (k !== 0) {
    const flux = fluxOfStep(k)
    return bare ? { ...planet, wet, bare: true, flux } : { ...planet, wet, flux }
  }
  if (wet === planet.wet && !bare) {
    return planet
  }
  return bare ? { ...planet, wet, bare: true } : { ...planet, wet }
}

/* The one place a world's class is decided by impacts and climate: the spec as it is now, with each slot's wet state and air read from the two trait bits and its light share from its climate nibble. Zero words and every untouched planet keep their own objects, so identity-keyed readers see no change. Memoised per spec by traits + 65536 x climate, exact in a double. */
export function effectiveSpec(made: SystemSpec, traits: number, climate: number, ceiling = 0): SystemSpec {
  const spec = cappedSpec(made, ceiling)
  if (traits === 0 && climate === 0) {
    return spec
  }
  let byKey = effective.get(spec)
  if (byKey === undefined) {
    byKey = new Map()
    effective.set(spec, byKey)
  }
  const word = climate >>> 0
  const key = climate === 0 ? traits : traits + CLIMATE_KEY * word
  let hit = byKey.get(key)
  if (hit === undefined) {
    hit = { designation: spec.designation, planets: spec.planets.map((planet) => effectivePlanet(planet, traits, word)), belts: spec.belts }
    byKey.set(key, hit)
  }
  return hit
}

/* Life reads a hit through its world: an icy ocean world sits under an ice shell, so a tier 3 hit does nothing to it and a tier 4 hit acts as tier 3. This tier feeds noteImpact only, never the bits. */
export function lifeTierOf(tier: ImpactTier, shelled: boolean): 0 | ImpactTier {
  if (!shelled) {
    return tier
  }
  return tier === 4 ? 3 : 0
}
