import { layAlbedo } from '../../../../render/closer/light/albedo'
import { mixTones, TONES, type Albedo } from '../../../../render/closer/light/lut'
import { sunAt, type Rgb } from '../../../../render/closer/light/sun'
import { M, MAT_NAMES } from '../../../../render/closer/mats.constants'
import type { CloserSite } from '../../../../render/closer/types'
import { starTintOf } from '../../../../render/relief/reliefRamps'
import { LAND_RUNG } from '../../../../surface/lifeGate'
import { rockTintOf } from '../../../../surface/look'
import { globeInks } from './globeTones'
import type { SunWay } from '../ground'
import { BARE_INK, DRY_INK, FILM_INK, FROST_INK, GREY_INK, LAVA_INK, SUN_UP, type Inks } from '../ground.constants'
import type { GroundWorld } from '../groundWorld'
import { darkRock } from '../../../yonder/ground/deepen'

export interface GroundInks {
  bare: Uint32Array
  green: Uint32Array
  dust: readonly [number, number, number]
  way: SunWay
}

/* The bare colours of a kind of world; null where its own life has already covered it. */
export function bareInkOf({ surface, rung }: GroundWorld, dry: boolean): Inks | null {
  if (surface.cls === 'lava') {
    return LAVA_INK
  }
  if (surface.cls === 'frozen' || surface.cls === 'icy-ocean') {
    return FROST_INK
  }
  if (!surface.atmosphere && surface.cls !== 'desert') {
    return GREY_INK
  }
  if (dry) {
    return DRY_INK
  }
  return rung >= LAND_RUNG ? null : BARE_INK
}

const SUMMER = 1

/* What a ground is made of before any light falls on it: as it is, and as its first life would have it. */
export interface Stuff {
  land: Albedo
  film: Albedo
  /* The colour of its star. */
  tint: Rgb
}

export function stuffOf(world: GroundWorld, site: CloserSite, dry: boolean, dyes: Inks): Stuff {
  const inputs = world.climate.tint
  const rock = inputs === undefined ? null : rockTintOf(inputs.look.metals, inputs.look.age, inputs.massEarth, inputs.tempK)
  const kind = bareInkOf(world, dry)
  const seen = kind === FROST_INK || kind === GREY_INK
  const own = kind !== null && seen ? globeInks(world, kind, kind === FROST_INK) : kind
  const lay = (inks: Inks, stained: boolean): Albedo => layAlbedo(site, { ...dyes, ...inks }, SUMMER, 0, new Uint8Array(MAT_NAMES.length * 3), stained ? rock : null)
  const land = lay(own ?? {}, !seen)
  darkRock(land)
  return { land, film: own === null ? land.slice() : lay({ ...own, ...FILM_INK }, false), tint: (inputs === undefined ? null : starTintOf(inputs)) ?? [1, 1, 1] }
}

/* Two tables for one ground, as it is and as life would have it, under the sun of the place. */
export function mixInks(world: GroundWorld, site: CloserSite, dry: boolean, side: number, up: number, dyes: Inks): GroundInks {
  const { land, film, tint } = stuffOf(world, site, dry, dyes)
  const sun = sunAt(side, Math.min(SUN_UP.most, Math.max(SUN_UP.least, up)), tint)
  const bare = new Uint32Array(TONES * 2)
  const green = new Uint32Array(TONES * 2)
  mixTones(land, sun, bare)
  mixTones(film, sun, green)
  const at = M.sand * 3
  return { bare, green, dust: [land[at], land[at + 1], land[at + 2]], way: { x: sun.x, y: sun.y, z: sun.z } }
}
