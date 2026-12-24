import { ART_SCALE, STAR_GROWTH } from '../config'
import { livingIsB, type PairDisplay } from '../systems/pairDisplay'
import { isBrownDwarf } from '../systems/rareStars'
import { systemViewAlpha } from './camera'
import { BROWN_PX, COMPANION_LEAST_PX, GIANT_SIZE, POINT_BELOW_PX, SMALLEST_DISC_PX, SPRITE_MAX_PX, STAR_SIZE, SYSTEM_SIZE, YOUNG } from './star.constants'

/* The one owner of a star's size (LB-134): on the map up to Z0 and, grown with the zoom, past it. A size is exact, so a close-up grows with its star without steps; what is drawn at map size is rounded by `drawnRadius`. */

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

/* A disc is drawn half a pixel off a whole radius, so it is round, or as one pixel. */
export function drawnRadius(px: number): number {
  return px < POINT_BELOW_PX ? 1 : px < 2 ? SMALLEST_DISC_PX : Math.floor(px) + 0.5
}

/* How far a star has gathered: 0 while it is a protostar, 1 when it has grown into its own size. */
export function gatheredOf(age: number): number {
  const t = clamp01((age / STAR_GROWTH.protostarAge - 1) / (YOUNG.grownBy - 1))
  return t * t * (3 - 2 * t)
}

export function starSizePx(mass: number, age = Infinity): number {
  if (isBrownDwarf(mass)) {
    return BROWN_PX
  }
  const own = Math.min(STAR_SIZE.most, Math.max(STAR_SIZE.least, STAR_SIZE.base + STAR_SIZE.perDoubling * Math.log2(Math.max(1, mass))))
  const young = age === Infinity ? 1 : gatheredOf(age)
  return Math.min(own, YOUNG.px) + Math.max(0, own - YOUNG.px) * young
}

/* How far a star has turned into a giant, 0 to 1, by the share of its fuel it has used. */
export function giantGrownOf(life: number): number {
  const t = clamp01((life - GIANT_SIZE.from) / GIANT_SIZE.grows)
  return t * t * (3 - 2 * t)
}

/* A giant's size at a zoom; `life` is the share of its fuel it has used, from GIANT_SIZE.from to 1. */
export function giantSizeAt(life: number, mass: number, zoom: number): number {
  const { from, first, swell, heavy, heavyFrom } = GIANT_SIZE
  const own = first + swell * clamp01((life - from) / (1 - from)) + (mass > heavyFrom ? heavy : 0)
  const star = starSizeAt(mass, zoom)
  return star + (own - star) * giantGrownOf(life)
}

/* A giant's disc is drawn by half pixels. */
export function drawnGiantRadius(px: number): number {
  return Math.max(1, Math.round(px * 2) / 2)
}

/* A star's radius on screen, for all who draw it, ring it or point at it: rounded while it is small enough to be a kept picture, exact past that, where it grows without steps. */
export function onScreen(r: number, giant: boolean): number {
  return r > SPRITE_MAX_PX ? r : giant ? drawnGiantRadius(r) : drawnRadius(r)
}

/* The most a giant can be of its star's own radius on the map: the star's at first, GIANT_SCALE times it once grown. */
export function giantMostPx(size: number, life: number): number {
  return size * (1 + (GIANT_SIZE.scale - 1) * giantGrownOf(life))
}

/* A star's own size at a zoom: by its mass on the map, and a little more even among its worlds, which it holds to Z0; past that the caller grows it. */
export function starSizeAt(mass: number, zoom: number, age = Infinity): number {
  const map = starSizePx(mass, age)
  return map + (starBasePx(mass, age) - map) * systemViewAlpha(zoom * ART_SCALE)
}

/* A star's size in the system view and at Z0, where its close-up starts. */
export function starBasePx(mass: number, age = Infinity): number {
  return SYSTEM_SIZE.least + SYSTEM_SIZE.share * (starSizePx(mass, age) - STAR_SIZE.least)
}

/* The lesser sun of a pair is drawn smaller than the greater one. */
export function companionSizeAt(pair: PairDisplay, zoom: number, age = Infinity): number {
  const own = starSizeAt(pair.mB, zoom, age)
  return livingIsB(pair) || pair.mB >= pair.mA ? own : Math.max(COMPANION_LEAST_PX, Math.min(own, starSizeAt(pair.mA, zoom, age) - 1))
}
