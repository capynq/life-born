import { hash32 } from '../sim/rng'
import { AU_PER_X, T_EQ_K } from './constants'
import { AIR_LOSS, BARE_CORE, CORE_SIZE, CRUMBLE, HARD_LIGHT, PUFF } from './rareWorlds.constants'
import type { PlanetSpec } from './types'

/* Worlds their star or their youth has changed (LB-144), by cause alone: a page rule that changes neither what a world is made of nor its class. Every share moves smoothly with age and light. */
export interface WorldWear {
  /* How strongly its air streams off, its rock boils off as dust, its young air is swollen, and how far a giant is stripped to its core: 0 to 1 each. */
  air: number
  dust: number
  puff: number
  core: number
}

type Worn = Pick<PlanetSpec, 'composition' | 'massEarth' | 'radiusEarth' | 'x' | 'm0' | 'flux'>

const UNIT = 1 / 4294967296

function ease([from, to]: readonly [number, number], v: number): number {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* Whether a world can ever wear any of it: most cannot, and need not be asked again. */
export function canWear({ composition, massEarth }: Worn): boolean {
  return composition === 'hotJupiter' || composition === 'subNeptune' || massEarth < CRUMBLE.massEarth[1]
}

const hardLight = (starAge: number): number => Math.max(HARD_LIGHT.rest, Math.min(1, Math.pow(Math.max(starAge, 1) / HARD_LIGHT.youngS, -HARD_LIGHT.fade)))

function airOf(p: Worn, flux: number, starAge: number): number {
  const rate = (flux * hardLight(starAge) * p.radiusEarth ** 3) / p.massEarth
  return ease([Math.log(AIR_LOSS[0]), Math.log(AIR_LOSS[1])], Math.log(Math.max(rate, 1e-9)))
}

function puffOf(p: Worn, tempK: number, age: number): number {
  if (hash32(Math.floor(p.m0 * 1e8), PUFF.salt) * UNIT >= PUFF.share) {
    return 0
  }
  return (1 - ease(PUFF.massEarth, p.massEarth)) * (1 - ease(PUFF.coolK, tempK)) * (1 - ease(PUFF.ageS, age))
}

/* `lum`: its star's light in Suns; `starAge` and `age`: of the star and of the world, in game seconds. */
export function worldWear(p: Worn, lum: number, starAge: number, age: number): WorldWear {
  const flux = ((p.flux ?? 1) * lum) / (p.x * AU_PER_X) ** 2
  const tempK = T_EQ_K * Math.pow(flux, 0.25)
  const wear: WorldWear = { air: 0, dust: 0, puff: 0, core: 0 }
  if (p.composition === 'subNeptune') {
    wear.air = airOf(p, flux, starAge)
    wear.puff = puffOf(p, tempK, age)
  } else if (p.composition === 'hotJupiter') {
    wear.core = ease(BARE_CORE.boiled, ((flux * starAge) / BARE_CORE.unit) * (BARE_CORE.perEarths / p.massEarth))
    wear.air = Math.max(airOf(p, flux, starAge) * (1 - wear.core), 4 * wear.core * (1 - wear.core))
  } else if (p.composition === 'rocky' || p.composition === 'icy') {
    wear.dust = ease(CRUMBLE.hotK, tempK) * (1 - ease(CRUMBLE.massEarth, p.massEarth))
  }
  return wear
}

const between = (from: number, to: number, share: number): number => from * Math.pow(to / from, share)

function coreMassOf(massEarth: number): number {
  return CORE_SIZE.massEarth * Math.pow(massEarth / CORE_SIZE.ofEarths, CORE_SIZE.massPower)
}

/* Its mass and radius in Earths as its picture and its card have them. */
export function wornSize({ massEarth, radiusEarth }: Pick<PlanetSpec, 'massEarth' | 'radiusEarth'>, { puff, core }: WorldWear): { massEarth: number; radiusEarth: number } {
  const left = coreMassOf(massEarth)
  const bare = CORE_SIZE.radiusEarth * Math.pow(left / CORE_SIZE.massEarth, CORE_SIZE.radiusPower)
  return { massEarth: between(massEarth, left, core), radiusEarth: core > 0 ? between(radiusEarth, bare, core) : radiusEarth * (1 + (PUFF.swell - 1) * puff) }
}
