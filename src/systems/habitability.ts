import { lightOfLum, planetStateFor } from './classify'
import { lostCause } from './lost'
import { pairKeepsPlanet, type PairDisplay } from './pairDisplay'
import { systemOfStar } from './seed'
import { starLight } from './star'
import type { PlanetSpec, PlanetState, StarLight, SystemSpec } from './types'

const SPEC_MEMO_CAP = 8192

export interface SystemSummary {
  planets: number
  habitable: number
  bestIndex: number
  worlds?: readonly number[]
}

export const EMPTY_SUMMARY: SystemSummary = { planets: 0, habitable: 0, bestIndex: -1 }

export function isHabitable(state: Pick<PlanetState, 'inHabitableZone' | 'cls'>): boolean {
  return state.inHabitableZone && (state.cls === 'ocean' || state.cls === 'temperate')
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
