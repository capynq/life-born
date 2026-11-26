import { STELLAR } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { effectivePlanet, effectiveSpec } from './bombardment'
import { lightOfLum, planetStateFor } from './classify'
import { slotStatus } from './lost'
import { equivalentMass, livingIsB, pairKeepsPlanet, primaryMassOf, type PairDisplay } from './pairDisplay'
import { specFor } from './specMemo'
import { gameSecondsOfYears, lifetimeOfMass, starLight } from './star'
import type { PlanetSpec, PlanetState, StarLight, SystemSpec } from './types'

const MS_BRIGHTENING = 0.93
const GIANT_GAIN = 100
const WD_BIRTH_FACTOR = 0.01
const WD_COOL_GAME_S = gameSecondsOfYears(1e9)
const WD_COOL_EXPONENT = 1.4

export interface SystemSummary {
  planets: number
  habitable: number
  bestIndex: number
  worlds?: readonly number[]
}

export const EMPTY_SUMMARY: SystemSummary = { planets: 0, habitable: 0, bestIndex: -1 }

export interface HostTime {
  ageSeconds: number
  kind: number
  giant: boolean
}

export interface AgeColumns {
  kind: ArrayLike<number>
  age?: ArrayLike<number> | undefined
  flags?: ArrayLike<number> | undefined
}

export interface AgedHost {
  mass: number
  pair: PairDisplay | null
}

/* The one habitability predicate (the HUD count, N, the strip marks, the cards, saves and life all read it). A surface world in the zone with water: an ocean or temperate class. A tidally locked world keeps it only if it is massive enough to carry heat to its night side (`nightFrozen` is false), as real models say a thick atmosphere can; a small one freezes its air out there. Icy ocean worlds, sub-Neptunes and giants are not surface-habitable: an ocean sealed under ice has no sunlit surface, but `holdsHiddenOcean` worlds climb their own slower life ladder (see slotMode and systems/life.ts). */
export function isHabitable(state: Pick<PlanetState, 'inHabitableZone' | 'cls' | 'nightFrozen'>): boolean {
  return state.inHabitableZone && (state.cls === 'ocean' || state.cls === 'temperate') && state.nightFrozen !== true
}

export function holdsHiddenOcean(state: Pick<PlanetState, 'cls'>): boolean {
  return state.cls === 'icy-ocean'
}

export function hostTimeOf(columns: AgeColumns, index: number): HostTime {
  return {
    ageSeconds: columns.age === undefined ? 0 : columns.age[index],
    kind: columns.kind[index],
    giant: columns.flags !== undefined && (columns.flags[index] & Flag.Giant) !== 0,
  }
}

export function hostLight(mass: number, host: HostTime): number {
  const base = starLight(mass).lum
  if (host.kind === Kind.WhiteDwarf) {
    return base * WD_BIRTH_FACTOR * Math.pow(1 + Math.max(0, host.ageSeconds) / WD_COOL_GAME_S, -WD_COOL_EXPONENT)
  }
  if (!host.giant && !(host.ageSeconds > 0)) {
    return base
  }
  const fuel = Math.min(1, Math.max(0, host.ageSeconds) / lifetimeOfMass(mass))
  const turnoff = base * (1 + MS_BRIGHTENING * STELLAR.giantFrom)
  if (!host.giant) {
    return base * (1 + MS_BRIGHTENING * Math.min(fuel, STELLAR.giantFrom))
  }
  const ramp = Math.min(1, Math.max(0, (Math.max(fuel, STELLAR.giantFrom) - STELLAR.giantFrom) / (1 - STELLAR.giantFrom)))
  return turnoff * (1 + (GIANT_GAIN - 1) * ramp)
}

/* The pair's light (systemLight) with the living star's own light aged: A until it dies, then B (primaryMassOf), whose light counts only in a close pair. */
function pairLumOf(pair: PairDisplay, livingLum: number): number {
  const withB = pair.stage !== 'single' && pair.regime === 'close' && pair.mB > 0
  if (livingIsB(pair)) {
    const dead = starLight(pair.mA).lum
    return withB ? dead + livingLum : dead
  }
  return withB ? livingLum + starLight(pair.mB).lum : livingLum
}

export function ageHost(mass: number, pair: PairDisplay | null, host: HostTime | undefined): AgedHost {
  if (host === undefined) {
    return { mass, pair }
  }
  if (pair === null) {
    const lum = hostLight(mass, host)
    return lum === starLight(mass).lum ? { mass, pair } : { mass: equivalentMass(lum), pair }
  }
  const living = primaryMassOf(pair)
  const aged = hostLight(living, host)
  if (aged === starLight(living).lum) {
    return { mass, pair }
  }
  const lum = pairLumOf(pair, aged)
  return { mass, pair: { ...pair, lum, lightMass: equivalentMass(lum) } }
}

/* The one light every habitability reading uses: the zone ring, the system and galaxy cards, the strip, the HUD count and Next habitable. */
export function habitabilityLight(mass: number, pair: PairDisplay | null = null): StarLight {
  return pair === null ? starLight(mass) : lightOfLum(pair.lum)
}

export function habitabilityOf(planet: PlanetSpec, mass: number, pair: PairDisplay | null = null): PlanetState {
  return planetStateFor(planet, habitabilityLight(mass, pair))
}

/* What a slot can carry: 0 nothing, 1 surface life, 2 life under ice. */
export type SlotMode = 0 | 1 | 2

export function modeOfState(state: Pick<PlanetState, 'inHabitableZone' | 'cls' | 'nightFrozen'>): SlotMode {
  return isHabitable(state) ? 1 : holdsHiddenOcean(state) ? 2 : 0
}

/* The state of one slot as the page and the sim read it, or null when the slot is not there (never formed, still forming, stripped, engulfed, or left out by a close companion). The planet goes through the impact traits and the climate word first, so pass both 0 for a spec that is already effective. */
export function slotStateOf(planet: PlanetSpec, light: StarLight, mask: number, cut: number, forming: number, pair: PairDisplay | null, traits: number, climate: number): PlanetState | null {
  if (slotStatus(planet, mask, cut, forming) !== null || (pair !== null && !pairKeepsPlanet(pair, planet))) {
    return null
  }
  return planetStateFor(traits === 0 && climate === 0 ? planet : effectivePlanet(planet, traits, climate), light)
}

/* The one slot predicate: whether a world carries surface life, life under ice, or neither. The sim's life ticks read it; summarizeSystem uses its two halves (slotStateOf and modeOfState) because it also needs the state. */
export function slotMode(planet: PlanetSpec, light: StarLight, mask: number, cut: number, forming: number, pair: PairDisplay | null, traits: number, climate: number): SlotMode {
  const state = slotStateOf(planet, light, mask, cut, forming, pair, traits, climate)
  return state === null ? 0 : modeOfState(state)
}

export function summarizeSystem(spec: SystemSpec, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null, forming = 0): SystemSummary {
  const light: StarLight = habitabilityLight(mass, pair)
  const centreAU = (light.hzInnerAU + light.hzOuterAU) / 2
  let planets = 0
  const worlds: { index: number; gap: number }[] = []
  for (let k = 0; k < spec.planets.length; k++) {
    const state = slotStateOf(spec.planets[k], light, mask, cut, forming, pair, 0, 0)
    if (state === null) {
      continue
    }
    planets++
    if (modeOfState(state) === 1) {
      worlds.push({ index: k, gap: Math.abs(state.aAU - centreAU) })
    }
  }
  if (planets === 0) {
    return EMPTY_SUMMARY
  }
  worlds.sort((a, b) => a.gap - b.gap || a.index - b.index)
  return { planets, habitable: worlds.length, bestIndex: worlds.length > 0 ? worlds[0].index : -1, worlds: worlds.map((w) => w.index) }
}

export function summarizeStar(worldSeed: number, sysId: number, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null, forming = 0, traits = 0, climate = 0): SystemSummary {
  return summarizeSystem(effectiveSpec(specFor(worldSeed, sysId), traits, climate), mass, mask, cut, pair, forming)
}
