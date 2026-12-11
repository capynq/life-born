import type { CometAim } from '../systems/comet'

/* One impactor the page shows (LB-129): a row of the watched host's impact table with its path built once, and the numbers of this tick. Lengths are in world units on the star's own system scale (the planets' drawn offsets), so the head's screen place is the star's plus `dx * pixelsPerWorld`. */
export interface ImpactItem {
  key: number
  slot: number
  tier: number
  shower: boolean
  shielded: boolean
  sizeKm: number
  shape: number
  hitStep: number
  hitYear: number
  hitEpoch: number
  aim: CometAim
  /* Years before the hit, 0 once it has landed. */
  years: number
  /* The head's drawn offset from the star, the distance from the star in AU and the unit vector away from it (the tail's direction). */
  dx: number
  dy: number
  rAU: number
  tx: number
  ty: number
  /* The target's drawn offset from the star at the hit, where the path ends. */
  endDx: number
  endDy: number
  /* The unit vector from the target toward where the comet comes from (screen axes): the side of the world it strikes. */
  inX: number
  inY: number
  /* The reach of the system's picture in world units (IMPACT_REACH times the outermost drawn orbit) and how much of the comet is shown this tick: 1 inside the reach's inner part, fading to 0 at its edge, so a comet still far out is neither drawn in the void nor picked. */
  reach: number
  shown: number
  landed: boolean
  landedAt: number
  /* 1 at the moment of landing down to 0 at the end of the afterglow, 0 before the hit. */
  glow: number
}

/* What the system draw and the close-up read each tick: the items of the one watched host, a live list (items.length is the count). */
export interface ImpactDrawSet {
  hostId: number
  items: ImpactItem[]
}

export function emptyImpactDrawSet(): ImpactDrawSet {
  return { hostId: -1, items: [] }
}
