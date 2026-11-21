import { STELLAR } from '../config'
import { Flag, Kind } from '../sim/bodies'
import { lightOfLum, planetStateFor } from './classify'
import { lostCause } from './lost'
import { equivalentMass, pairKeepsPlanet, type PairDisplay } from './pairDisplay'
import { systemOfStar } from './seed'
import { starLight } from './star'
import type { PlanetSpec, PlanetState, StarLight, SystemSpec } from './types'

const SPEC_MEMO_CAP = 8192
const SUN_LIFETIME_YEARS = 1e10
const YEARS_PER_GAME_SECOND = SUN_LIFETIME_YEARS / STELLAR.tauRef
const MS_BRIGHTENING = 0.93
const GIANT_GAIN = 100
const WD_BIRTH_FACTOR = 0.01
const WD_COOL_GAME_S = 1e9 / YEARS_PER_GAME_SECOND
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

export function isHabitable(state: Pick<PlanetState, 'inHabitableZone' | 'cls'>): boolean {
  return state.inHabitableZone && (state.cls === 'ocean' || state.cls === 'temperate')
}

export function lifetimeOfMass(mass: number): number {
  return Math.max(STELLAR.minLifetime, STELLAR.tauRef * Math.pow(mass / STELLAR.massRef, -STELLAR.exponent))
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

function pairLumOf(pair: PairDisplay, primaryLum: number): number {
  if (pair.stage === 'single' || pair.regime !== 'close' || pair.mB <= 0) {
    return primaryLum
  }
  return primaryLum + starLight(pair.mB).lum
}

export function ageHost(mass: number, pair: PairDisplay | null, host: HostTime | undefined): AgedHost {
  if (host === undefined) {
    return { mass, pair }
  }
  if (pair === null) {
    const lum = hostLight(mass, host)
    return lum === starLight(mass).lum ? { mass, pair } : { mass: equivalentMass(lum), pair }
  }
  const primary = hostLight(pair.mA, host)
  if (primary === starLight(pair.mA).lum) {
    return { mass, pair }
  }
  const lum = pairLumOf(pair, primary)
  return { mass, pair: { ...pair, lum, lightMass: equivalentMass(lum) } }
}

/* The one light every habitability reading uses: the zone ring, the system and galaxy cards, the strip, the HUD count and Next habitable. */
export function habitabilityLight(mass: number, pair: PairDisplay | null = null): StarLight {
  return pair === null ? starLight(mass) : lightOfLum(pair.lum)
}

export function habitabilityOf(planet: PlanetSpec, mass: number, pair: PairDisplay | null = null): PlanetState {
  return planetStateFor(planet, habitabilityLight(mass, pair))
}

export function summarizeSystem(spec: SystemSpec, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null): SystemSummary {
  const light: StarLight = habitabilityLight(mass, pair)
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
    return EMPTY_SUMMARY
  }
  worlds.sort((a, b) => a.gap - b.gap || a.index - b.index)
  return { planets, habitable: worlds.length, bestIndex: worlds.length > 0 ? worlds[0].index : -1, worlds: worlds.map((w) => w.index) }
}

const specMemo = new Map<number, { seed: number; spec: SystemSpec }>()

function memoSpec(worldSeed: number, sysId: number): SystemSpec {
  const hit = specMemo.get(sysId)
  if (hit !== undefined && hit.seed === worldSeed) {
    return hit.spec
  }
  if (specMemo.size >= SPEC_MEMO_CAP) {
    specMemo.clear()
  }
  const spec = systemOfStar(worldSeed, sysId)
  specMemo.set(sysId, { seed: worldSeed, spec })
  return spec
}

export function summarizeStar(worldSeed: number, sysId: number, mass: number, mask = 0, cut = 0, pair: PairDisplay | null = null): SystemSummary {
  return summarizeSystem(memoSpec(worldSeed, sysId), mass, mask, cut, pair)
}
