import { MOONS } from '../config'
import { hash32 } from '../sim/rng'
import { lightOfLum, planetStateFor } from './classify'
import { AU_PER_X, FROZEN_K, T_EQ_K } from './constants'
import { SNOW_X } from './moons.constants'
import { isGiant } from './formation'
import { modeOfState, type SlotMode } from './habitability'
import { ladderOf, nextRung, PLANET_LIFE_SLOTS, type RungSpec } from './life'
import { slotStatus } from './lost'
import { pairKeepsPlanet, type PairDisplay } from './pairDisplay'
import { starSystemSeed } from './seed'
import { specFor } from './specMemo'
import type { MoonSpec, PlanetSpec, PlanetState, StarLight, SystemSpec } from './types'

/* The pure moon and rogue model (LB-8 P1m, design 2026-11-26-powers 2.6). Every input is the spec or the host's light, so sim and page agree and an untouched moon saves nothing. Nothing in the sim reads it yet. */

export type MoonComposition = 'rocky' | 'icy'
export type MoonClass = 'icy-ocean' | 'frozen' | 'barren' | 'volcanic' | 'temperate' | 'desert'

/* What a moon is from its spec alone: the light decides the rest at each read. `key` is 8 x slot + moon, the key a comet's water is kept under. */
export interface MoonFacts {
  slot: number
  moon: number
  key: number
  radiusEarth: number
  composition: MoonComposition
  density: number
  massEarth: number
  heat: number
  volcanic: boolean
  wetByNature: boolean
}

export interface MoonState {
  tempK: number
  q: number
  wet: boolean
  air: boolean
  haze: boolean
  cls: MoonClass
  mode: SlotMode
  inHabitableZone: boolean
}

const HEAT_PARENT_MASS = 318
const HEAT_RADIUS = 0.245
const HEAT_ECC = 0.009
const HEAT_XM = 0.085
const AIR_REF_K = 288
const KEY_MOONS = 8
const MOON_DRAW_BASE = 64
const ROGUE_DRAW_BASE = 128
const SALT_WET = 0x6d776574
const UINT32_SCALE = 1 / 4294967296
const CANDIDATE_MEMO_CAP = 8192

/* A light with no star: the zone sits at 0, so every orbit is beyond its cold edge (a rogue's light). */
export const DARK_LIGHT: StarLight = lightOfLum(0)

/* The zone's cold edge is the same equilibrium temperature at every luminosity, since the zone scales with the root of it. */
const ZONE_COLD_K = T_EQ_K / Math.sqrt(lightOfLum(1).hzOuterAU)

export function moonKey(slot: number, moon: number): number {
  return KEY_MOONS * slot + moon
}

/* The slot a moon's or a rogue's life draws are keyed by, clear of every planet slot and of each other. */
export function moonDrawSlot(slot: number, moon: number): number {
  return MOON_DRAW_BASE + moonKey(slot, moon)
}

export function rogueDrawSlot(rogueIdx: number): number {
  return ROGUE_DRAW_BASE + rogueIdx
}

/* What a life entry's or a life event's slot names: a planet below PLANET_LIFE_SLOTS, a moon from moonDrawSlot, a rogue from rogueDrawSlot. */
export type LifeSlotKind = 'planet' | 'moon' | 'rogue'

export function lifeSlotKind(slot: number): LifeSlotKind {
  return slot >= ROGUE_DRAW_BASE ? 'rogue' : slot >= MOON_DRAW_BASE ? 'moon' : 'planet'
}

/* The one planet test for a life entry or a life event: a planet's slot, never a moon's or a rogue's. Civilisations rise on planets only, so the civ hooks read nothing else. */
export const isPlanetLifeSlot = (slot: number): boolean => slot >= 0 && slot < PLANET_LIFE_SLOTS

/* The parent slot and the moon index of a moon's life slot. */
export function moonOfLifeSlot(slot: number): { slot: number; moon: number } {
  const key = slot - MOON_DRAW_BASE
  return { slot: Math.floor(key / KEY_MOONS), moon: key % KEY_MOONS }
}

export const rogueIdxOfLifeSlot = (slot: number): number => slot - ROGUE_DRAW_BASE

/* The tidal power law, Mp^2.5 R^5 e^2 a^-7.5, normalised to 1 for a Europa of a Jupiter at the median moon spacing. */
export function tidalHeat(parentMass: number, moon: Pick<MoonSpec, 'radiusEarth' | 'e' | 'xm'>): number {
  return (
    Math.pow(parentMass / HEAT_PARENT_MASS, 2.5) *
    Math.pow(moon.radiusEarth / HEAT_RADIUS, 5) *
    Math.pow(moon.e / HEAT_ECC, 2) *
    Math.pow(HEAT_XM / moon.xm, 7.5)
  )
}

export function moonDensity(composition: MoonComposition): number {
  return composition === 'icy' ? MOONS.icyDensity : MOONS.rockyDensity
}

/* Escape speed over thermal speed, R sqrt(rho) sqrt(288 / T) in Earth units. */
export function airRatio(radiusEarth: number, density: number, tempK: number): number {
  return radiusEarth * Math.sqrt(density) * Math.sqrt(AIR_REF_K / tempK)
}

/* A moon shares its parent's equilibrium temperature: the parent's own greenhouse does not warm it. */
export function parentTempK(parent: Pick<PlanetSpec, 'x'>, light: StarLight): number {
  return (T_EQ_K * Math.pow(light.lum, 0.25)) / Math.sqrt(parent.x * AU_PER_X)
}

export function moonWetDraw(sysSeed: number, slot: number, moon: number): number {
  return hash32(hash32(hash32(sysSeed, SALT_WET), slot), moon) * UINT32_SCALE
}

/* Icy beyond the snow line, as the generator's pickComposition; a giant's moon heated past volcanicHeat has lost its ice and is rock (an Io). Icy moons are wet; a rocky one is wet on a keyed draw. */
export function moonFacts(sysSeed: number, parent: PlanetSpec, moon: MoonSpec, k: number): MoonFacts {
  const heat = tidalHeat(parent.madeMass ?? parent.massEarth, moon)
  const volcanic = isGiant(parent) && heat >= MOONS.volcanicHeat
  const composition: MoonComposition = parent.x >= SNOW_X && !volcanic ? 'icy' : 'rocky'
  const density = moonDensity(composition)
  const wetByNature = composition === 'icy' || moonWetDraw(sysSeed, parent.index, k) < MOONS.rockyWet
  return {
    slot: parent.index,
    moon: k,
    key: moonKey(parent.index, k),
    radiusEarth: moon.radiusEarth,
    composition,
    density,
    massEarth: density * Math.pow(moon.radiusEarth, 3),
    heat,
    volcanic,
    wetByNature,
  }
}

export function moonFactsOf(worldSeed: number, sysId: number, slot: number, moon: number): MoonFacts {
  const parent = specFor(worldSeed, sysId).planets[slot]
  return moonFacts(starSystemSeed(worldSeed, sysId), parent, parent.moons[moon], moon)
}

export function moonWetNow(facts: MoonFacts, moonWet: readonly number[] | undefined): boolean {
  return facts.wetByNature || (moonWet !== undefined && moonWet.includes(facts.key))
}

function moonClass(facts: MoonFacts, tempK: number, wet: boolean, air: boolean, inZone: boolean, beyondCold: boolean): MoonClass {
  if (facts.volcanic) {
    return 'volcanic'
  }
  if (facts.composition === 'icy') {
    if (!beyondCold) {
      return 'barren'
    }
    return facts.heat >= MOONS.oceanHeat || facts.radiusEarth >= MOONS.radiogenicRadius ? 'icy-ocean' : 'frozen'
  }
  if (air && inZone) {
    return wet ? 'temperate' : 'desert'
  }
  return tempK < FROZEN_K ? 'frozen' : 'barren'
}

/* The moon under its parent's light now. `wet` is the rocky moon's water (its draw, or a comet's); an icy moon's water is its ice, kept only beyond the zone's cold edge, where it also may hold air: haze, a look that moves no mode. Tidally locked to its parent, a moon is never night-frozen. */
export function moonStateFor(parent: PlanetSpec, facts: MoonFacts, light: StarLight, wet = facts.wetByNature): MoonState {
  const aAU = parent.x * AU_PER_X
  const tempK = parentTempK(parent, light)
  const inHabitableZone = aAU >= light.hzInnerAU && aAU <= light.hzOuterAU
  const beyondCold = aAU > light.hzOuterAU
  const icy = facts.composition === 'icy'
  const q = airRatio(facts.radiusEarth, facts.density, tempK)
  const air = q >= MOONS.airQ && (!icy || beyondCold)
  const wetNow = icy ? beyondCold : wet
  const cls = moonClass(facts, tempK, wetNow, air, inHabitableZone, beyondCold)
  const mode: SlotMode = cls === 'icy-ocean' ? 2 : cls === 'temperate' ? 1 : 0
  return { tempK, q, wet: wetNow, air, haze: icy && air, cls, mode, inHabitableZone }
}

/* The moon's state, or null when its parent slot is not there (never formed, forming, stripped, engulfed or cut by a companion): a moon follows its parent's fate. */
export function moonSlotStateOf(parent: PlanetSpec, facts: MoonFacts, light: StarLight, mask: number, cut: number, forming: number, pair: PairDisplay | null, wet = facts.wetByNature): MoonState | null {
  if (slotStatus(parent, mask, cut, forming) !== null || (pair !== null && !pairKeepsPlanet(pair, parent))) {
    return null
  }
  return moonStateFor(parent, facts, light, wet)
}

/* Whether any light can give the moon life on its own: an icy moon with an ocean rule, or a wet rocky one that holds air at the zone's cold edge. Light-free, so the capped set never changes as the star ages. */
export function isMoonCandidate(facts: MoonFacts): boolean {
  if (facts.volcanic) {
    return false
  }
  if (facts.composition === 'icy') {
    return facts.heat >= MOONS.oceanHeat || facts.radiusEarth >= MOONS.radiogenicRadius
  }
  return facts.wetByNature && airRatio(facts.radiusEarth, facts.density, ZONE_COLD_K) >= MOONS.airQ
}

/* The natural life candidates of a system, lowest (slot, moon) first, at most MOONS.maxLife. A moon a comet made habitable is not in it: sparks bound those. */
export function candidatesOf(sysSeed: number, spec: SystemSpec): MoonFacts[] {
  const out: MoonFacts[] = []
  for (const parent of spec.planets) {
    for (let k = 0; k < parent.moons.length; k++) {
      const facts = moonFacts(sysSeed, parent, parent.moons[k], k)
      if (!isMoonCandidate(facts)) {
        continue
      }
      out.push(facts)
      if (out.length === MOONS.maxLife) {
        return out
      }
    }
  }
  return out
}

const candidateMemo = new Map<number, { seed: number; list: readonly MoonFacts[] }>()

export function moonCandidates(worldSeed: number, sysId: number): readonly MoonFacts[] {
  const hit = candidateMemo.get(sysId)
  if (hit !== undefined && hit.seed === worldSeed) {
    return hit.list
  }
  if (candidateMemo.size >= CANDIDATE_MEMO_CAP) {
    candidateMemo.clear()
  }
  const list = candidatesOf(starSystemSeed(worldSeed, sysId), specFor(worldSeed, sysId))
  candidateMemo.set(sysId, { seed: worldSeed, list })
  return list
}

/* A rogue is its planet under the dark light: a wet world of ICY_OCEAN_MASS or more keeps an ocean under its ice from its own heat. Frost needs water or ice, so a dry rock reads barren, not frozen (classify freezes every cold rock, wet or dry). Pass the effective spec: a rogue's traits are its own, bit rogueIdx. */
export function rogueStateOf(planet: PlanetSpec): PlanetState {
  const state = planetStateFor(planet, DARK_LIGHT)
  return state.cls === 'frozen' && planet.composition === 'rocky' && !planet.wet ? { ...state, cls: 'barren' } : state
}

export function rogueMode(planet: PlanetSpec): SlotMode {
  return modeOfState(rogueStateOf(planet))
}

const CAPPED_LADDERS: Record<1 | 2, readonly RungSpec[]> = {
  1: ladderOf(1).filter((step) => step.rung <= MOONS.surfaceTop),
  2: ladderOf(2).filter((step) => step.rung <= MOONS.iceTop),
}

/* No minds on moons or rogues in this build: their ladders are the planets' rungs, passes and floors, stopping at land on a surface and at many-celled life under ice. The sim passes this top to stepLadder and stalled, so the cap holds, not only shows. */
export function moonTopRung(mode: SlotMode): number {
  return mode === 1 ? MOONS.surfaceTop : mode === 2 ? MOONS.iceTop : 0
}

export function moonLadderOf(mode: SlotMode): readonly RungSpec[] {
  return mode === 0 ? [] : CAPPED_LADDERS[mode]
}

export function nextMoonRung(mode: SlotMode, rung: number): RungSpec | undefined {
  return nextRung(mode, rung, moonTopRung(mode))
}
