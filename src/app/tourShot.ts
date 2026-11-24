import { Kind } from '../sim/bodies'
import { nearImage } from '../render/period'
import type { FramingFrame } from './tourFraming'

/* The stars of a stop fill about a quarter of the view: the median reach of its stars is this share of the shorter side, which puts nearly all of them within a half of it. */
export const TOUR_FILL = 0.16
/* How far past the median reach a galaxy's stars show. */
export const TOUR_EXTENT = 2.2
/* The drawn radius of a typical star never passes this many art pixels: about what the old fixed zoom of 0.6 gave, so a small galaxy is not blown up into discs. */
export const TOUR_STAR_PX = 3.1
export const TOUR_ZOOM_CEIL = 1
/* A galaxy with its stars strewn wide is still framed no wider than this, so its core is not a few dots in an empty view. */
export const TOUR_ZOOM_FLOOR = 0.2
/* Where a galaxy with no star to measure is framed: the zoom at which a star is a dot. */
export const TOUR_FALLBACK_ZOOM = 0.6
export const TOUR_REACH_QUANTILE = 0.5
export const TOUR_NEIGHBOUR_MIN_STARS = 12
/* A galaxy whose stars (80% of them) cover less than this share of the shorter view side, even at its closest allowed zoom, is a blob in empty sky. */
export const TOUR_THIN_FILL = 0.12
/* A neighbour with this many times the stars of the target outweighs it: the stop then keeps it out of view altogether, zooming in rather than out, instead of fitting it whole. */
export const TOUR_BIG_RATIO = 3
const WIDE_QUANTILE = 0.8
const NUDGES = [0.8, 1.3, 0.65, 1.6, 0.5, 0.4] as const
const NUDGES_IN_FIRST = [1.3, 1.6, 0.8, 0.65, 0.5, 0.4] as const

export interface ShotFrame extends FramingFrame {
  radius: ArrayLike<number>
}

export interface Spread {
  reach: number
  wide: number
  typical: number
  stars: number
}

export interface Neighbour {
  dx: number
  dy: number
  reach: number
  /* Much bigger than the target (see TOUR_BIG_RATIO). */
  big?: boolean
}

export interface ShotZoom {
  zoom: number
  /* A neighbour still crosses the view's edge at this zoom, or a much bigger one shows in the view at all. */
  cut: boolean
  /* A much bigger neighbour still shows in the view. */
  crowded: boolean
}

export interface ShotView {
  viewW: number
  viewH: number
  minZoom: number
}

function quantile(sorted: number[], q: number): number {
  return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

/* How far a galaxy's stars reach from its centre, and how big a typical one is drawn per unit of zoom. */
export function spreadOf(frame: ShotFrame, members: ReadonlySet<number>, cx: number, cy: number): Spread {
  const reach: number[] = []
  const radii: number[] = []
  for (let i = 0; i < frame.count; i++) {
    if (frame.kind[i] !== Kind.Star || !members.has(frame.id[i])) {
      continue
    }
    reach.push(Math.hypot(nearImage(frame.x[i], cx, frame.period) - cx, nearImage(frame.y[i], cy, frame.period) - cy))
    radii.push(frame.radius[i])
  }
  reach.sort((a, b) => a - b)
  radii.sort((a, b) => a - b)
  return { reach: quantile(reach, TOUR_REACH_QUANTILE), wide: quantile(reach, WIDE_QUANTILE), typical: quantile(radii, 0.5), stars: reach.length }
}

/* The drawn size of a galaxy's typical star, per unit of zoom: the median radius of its stars. */
export function typicalRadius(frame: Pick<ShotFrame, 'count' | 'kind' | 'id' | 'radius'>, members: ReadonlySet<number>): number {
  const radii: number[] = []
  for (let i = 0; i < frame.count; i++) {
    if (frame.kind[i] === Kind.Star && members.has(frame.id[i])) {
      radii.push(frame.radius[i])
    }
  }
  radii.sort((a, b) => a - b)
  return quantile(radii, 0.5)
}

/* A neighbour is cut when its stars cross the view's edge: some inside and some outside. */
export function cutAt(n: Neighbour, zoom: number, view: ShotView): boolean {
  const hx = view.viewW / 2 / zoom
  const hy = view.viewH / 2 / zoom
  const ax = Math.abs(n.dx)
  const ay = Math.abs(n.dy)
  const touches = ax - n.reach < hx && ay - n.reach < hy
  const whole = ax + n.reach <= hx && ay + n.reach <= hy
  return touches && !whole
}

/* A much bigger neighbour clashes with the stop as soon as any of its stars show; a smaller one only when it is cut. */
export function clashAt(n: Neighbour, zoom: number, view: ShotView): boolean {
  if (n.big !== true) {
    return cutAt(n, zoom, view)
  }
  return Math.abs(n.dx) - n.reach < view.viewW / 2 / zoom && Math.abs(n.dy) - n.reach < view.viewH / 2 / zoom
}

export function starZoomCap(spread: Spread): number {
  return spread.typical > 0 ? Math.min(TOUR_ZOOM_CEIL, TOUR_STAR_PX / spread.typical) : TOUR_ZOOM_CEIL
}

/* The zoom of a galaxy stop: its stars fill a quarter of the view, no closer than the star cap and no wider than the floor, nudged so that no bigger neighbour sits half in frame. Beside a much bigger neighbour the nudges zoom in first, until it is out of the view. */
export function tourFrame(spread: Spread, neighbours: readonly Neighbour[], view: ShotView): ShotZoom {
  const cap = Math.max(view.minZoom, starZoomCap(spread))
  const lowest = Math.max(view.minZoom, TOUR_ZOOM_FLOOR)
  const viewMin = Math.min(view.viewW, view.viewH)
  const fit = spread.reach > 0 ? (TOUR_FILL * viewMin) / spread.reach : cap
  const base = Math.min(cap, Math.max(lowest, fit))
  const cuts = (zoom: number): Neighbour[] => neighbours.filter((n) => clashAt(n, zoom, view))
  const summary = (zoom: number): ShotZoom => {
    const cut = cuts(zoom)
    return { zoom, cut: cut.length > 0, crowded: cut.some((n) => n.big === true) }
  }
  if (cuts(base).length === 0) {
    return summary(base)
  }
  for (const factor of neighbours.some((n) => n.big === true) ? NUDGES_IN_FIRST : NUDGES) {
    const zoom = base * factor
    if (zoom > cap || zoom < lowest) {
      continue
    }
    if (cuts(zoom).length === 0) {
      return summary(zoom)
    }
  }
  return summary(base)
}

export function tourZoom(spread: Spread, neighbours: readonly Neighbour[], view: ShotView): number {
  return tourFrame(spread, neighbours, view).zoom
}

export interface ShotGalaxy {
  uid: number
  stars: number
  cx: number
  cy: number
  members: ReadonlySet<number>
}

export type ShotAnchor = (uid: number) => { x: number; y: number } | undefined

export interface Shot {
  zoom: number
  thin: boolean
}

/* The zoom for flying to a galaxy and whether it would be shown poorly there (its stars a thin blob, or a much bigger neighbour still cut by the view's edge), or undefined when there is no frame or no star to measure. */
export function galaxyShot(frame: ShotFrame | null, galaxies: readonly ShotGalaxy[], uid: number, anchorOf: ShotAnchor, view: ShotView): Shot | undefined {
  const target = galaxies.find((g) => g.uid === uid)
  if (frame === null || target === undefined) {
    return undefined
  }
  const at = anchorOf(uid) ?? { x: target.cx, y: target.cy }
  const spread = spreadOf(frame, target.members, at.x, at.y)
  if (spread.stars === 0) {
    return undefined
  }
  const neighbours: Neighbour[] = []
  for (const g of galaxies) {
    if (g.uid === uid || g.stars <= target.stars || g.stars < TOUR_NEIGHBOUR_MIN_STARS) {
      continue
    }
    const there = anchorOf(g.uid) ?? { x: g.cx, y: g.cy }
    const dx = nearImage(there.x, at.x, frame.period) - at.x
    const dy = nearImage(there.y, at.y, frame.period) - at.y
    neighbours.push({ dx, dy, reach: spreadOf(frame, g.members, there.x, there.y).reach * TOUR_EXTENT, big: g.stars >= TOUR_BIG_RATIO * target.stars })
  }
  const { zoom, crowded } = tourFrame(spread, neighbours, view)
  return { zoom, thin: crowded || (spread.wide * zoom) / Math.min(view.viewW, view.viewH) < TOUR_THIN_FILL }
}
