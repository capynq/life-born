import { hash32 } from '../sim/rng'
import { EARTHS_PER_SUN } from './birthDisc.constants'
import { AU_PER_X } from './constants'
import { PLANET_HOST_SHARE, CLAMP_SLACK, WIDE } from './rareBirth.constants'
import { isBrownDwarf } from './rareStars'
import { GAME_MASS_PER_SUN } from './star'
import { HOT_CLEAR_X, HOT_JUPITER_SPEC_CHANCE } from './variety'
import type { PlanetSpec } from './types'

export const GIANT_WINDOW: readonly [number, number] = [0.36, 3.6]
export const ROCKY_WINDOW: readonly [number, number] = [3.6, 36]
export const FORMATION_MAX = ROCKY_WINDOW[1]
export const NEVER_SHIFT = 8
export const FORMING_BITS = 8

/* Johnson & Li (2012): planetesimals, and so rocky worlds, form only above a critical [Fe/H] of -1.5 + log10(a / 1 AU). The radius is clamped at the generator's rocky edge (x = 1, 2.7 AU), so the outermost rocky slot, every icy slot and every giant core need the same 10^-1.07 = 0.085 Z☉. */
export const ROCKY_FEH_1AU = -1.5
export const ROCKY_CLAMP_AU = 2.7
export const ROCKY_FULL_Z = Math.pow(10, ROCKY_FEH_1AU) * ROCKY_CLAMP_AU

/* The critical [Fe/H] of a slot is jittered by up to this many dex, and a giant's chance falls by 10^(GIANT_BETA [Fe/H]) below solar (β = 1, ten times rarer per dex, as the owner chose; Fischer & Valenti fit 2). */
export const ROCKY_JITTER_DEX = 0.25
export const GIANT_BETA = 1

const FORMATION_SALT = 0x4f726d
const CORE_SALT = 0x4d6574
const GIANT_SALT = 0x476961
const HOT_SALT = 0x486f74

/* Hot Jupiters orbit about 0.7% of Sun-like stars at solar metallicity (Wright et al. 2012: 1.2% of FGK dwarfs in RV surveys, 0.5% in Kepler), ten times more often per dex of metals (the owner's β = 1, uncapped for them, up to 2%, the generator's rate) and far less often around red dwarfs, where the rate falls with the square of the host mass. */
export const HOT_JUPITER_SOLAR_RATE = 0.007
const HOT_HOST_EXPONENT = 2
const UINT32_SCALE = 1 / 4294967296

type Slot = Pick<PlanetSpec, 'index' | 'composition' | 'x' | 'wide'> & { massEarth?: number }

export function isGiant(planet: Pick<PlanetSpec, 'composition'>): boolean {
  return planet.composition === 'gasGiant' || planet.composition === 'iceGiant' || planet.composition === 'hotJupiter'
}

/* Giants and sub-Neptunes gather their hydrogen while the gas disc lasts, in the early window; every other world takes the rocky one. */
export function hasEnvelope(planet: Pick<PlanetSpec, 'composition'>): boolean {
  return isGiant(planet) || planet.composition === 'subNeptune'
}

/* Game seconds after the star's birth at which this slot appears. Giants draw log-uniform in the giant window, every other world in the rocky one. */
export function formsAt(worldSeed: number, sysId: number, planet: Pick<PlanetSpec, 'index' | 'composition'>): number {
  const window = hasEnvelope(planet) ? GIANT_WINDOW : ROCKY_WINDOW
  const u = hash32(hash32(hash32(worldSeed, sysId), planet.index), FORMATION_SALT) * UINT32_SCALE
  return window[0] * Math.pow(window[1] / window[0], u)
}

function slotDraw(worldSeed: number, sysId: number, index: number, salt: number): number {
  return hash32(hash32(hash32(worldSeed, sysId), index), salt) * UINT32_SCALE
}

/* The most an envelope planet of a host of this birth mass may weigh, in Earths. */
export function planetCeiling(hostMass: number): number {
  return (PLANET_HOST_SHARE * hostMass * EARTHS_PER_SUN) / GAME_MASS_PER_SUN
}

/* No envelope planet forms round a brown dwarf, nor one too far over its host's ceiling. */
function tooBigFor(planet: Pick<PlanetSpec, 'composition'> & { massEarth?: number }, hostMass: number): boolean {
  return hasEnvelope(planet) && (isBrownDwarf(hostMass) || (planet.massEarth ?? 0) > CLAMP_SLACK * planetCeiling(hostMass))
}

/* The ceiling to hold a system's planets to, when one that forms is over it, else undefined. */
export function clampCeiling(planets: readonly Pick<PlanetSpec, 'index' | 'composition' | 'massEarth'>[], never: number, hostMass: number): number | undefined {
  const ceiling = planetCeiling(hostMass)
  return planets.some((p) => hasEnvelope(p) && p.massEarth > ceiling && ((never >>> p.index) & 1) === 0) ? ceiling : undefined
}

/* Whether the star's birth mass lets the wide slot of its spec form: always from WIDE.heavySuns up, now and then from WIDE.midSuns, never below. */
export function wideForms(worldSeed: number, sysId: number, hostMass: number): boolean {
  const suns = hostMass / GAME_MASS_PER_SUN
  const chance = suns >= WIDE.heavySuns ? WIDE.chance : suns >= WIDE.midSuns ? WIDE.chanceMid : 0
  return slotDraw(worldSeed, sysId, 0, WIDE.gateSalt) * WIDE.chance < chance
}

/* Whether a slot forms around a star of `hostMass` (game mass) born at zRel = Z/Z☉ (the LB-63 planet rule). Every slot needs solids above the jittered Johnson & Li threshold at its clamped radius (a hot Jupiter's core forms out at the clamp and migrates in). A giant also needs its draw under 10^(β [Fe/H]), capped at 1, so the generator's giant rate stands for solar Z and richer stars gain none. A hot Jupiter follows its own rate instead. A star with no metals forms nothing. A wide giant is made by the disc breaking up, so any metals will do. */
export function formsWith(worldSeed: number, sysId: number, planet: Slot, zRel: number, hostMass = GAME_MASS_PER_SUN): boolean {
  if (!(zRel > 0) || tooBigFor(planet, hostMass)) {
    return false
  }
  if (planet.wide === true) {
    return true
  }
  const feh = Math.log10(zRel)
  const hot = planet.composition === 'hotJupiter'
  const aAU = hot ? ROCKY_CLAMP_AU : Math.min(planet.x * AU_PER_X, ROCKY_CLAMP_AU)
  const jitter = ROCKY_JITTER_DEX * (2 * slotDraw(worldSeed, sysId, planet.index, CORE_SALT) - 1)
  if (feh < ROCKY_FEH_1AU + Math.log10(aAU) + jitter) {
    return false
  }
  if (hot) {
    const hostFactor = Math.min(1, Math.pow(hostMass / GAME_MASS_PER_SUN, HOT_HOST_EXPONENT))
    const keep = (HOT_JUPITER_SOLAR_RATE / HOT_JUPITER_SPEC_CHANCE) * Math.pow(10, GIANT_BETA * feh) * hostFactor
    return slotDraw(worldSeed, sysId, planet.index, HOT_SALT) < Math.min(1, keep)
  }
  return !isGiant(planet) || slotDraw(worldSeed, sysId, planet.index, GIANT_SALT) < Math.min(1, Math.pow(10, GIANT_BETA * feh))
}

/* A host no planet is too big for. */
const ANY_HOST = 1000 * GAME_MASS_PER_SUN

/* Whether the metals alone keep a slot from forming, whatever the star weighs. */
export function metalsBlock(worldSeed: number, sysId: number, planet: Slot, zRel: number): boolean {
  return !formsWith(worldSeed, sysId, planet, zRel, ANY_HOST)
}

/* A bit per slot that never forms for this metallicity and host. A hot Jupiter that forms has swept the inner system: every other slot inside HOT_CLEAR_X never forms. */
export function barrenMask(worldSeed: number, sysId: number, planets: readonly Slot[], zRel: number, hostMass = GAME_MASS_PER_SUN): number {
  const sweeper = planets.find((planet) => planet.composition === 'hotJupiter' && formsWith(worldSeed, sysId, planet, zRel, hostMass))
  let bits = 0
  for (const planet of planets) {
    const swept = sweeper !== undefined && planet !== sweeper && planet.x < HOT_CLEAR_X
    if (planet.index < 32 && (swept || !formsWith(worldSeed, sysId, planet, zRel, hostMass))) {
      bits |= 1 << planet.index
    }
  }
  return bits >>> 0
}
