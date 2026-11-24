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
const WIDE_QUANTILE = 0.8
const NUDGES = [0.8, 1.3, 0.65, 1.6, 0.5, 0.4] as const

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

export function starZoomCap(spread: Spread): number {
  return spread.typical > 0 ? Math.min(TOUR_ZOOM_CEIL, TOUR_STAR_PX / spread.typical) : TOUR_ZOOM_CEIL
}

/* The zoom of a galaxy stop: its stars fill a quarter of the view, no closer than the star cap, nudged so that no bigger neighbour sits half in frame. */
export function tourZoom(spread: Spread, neighbours: readonly Neighbour[], view: ShotView): number {
  const cap = Math.max(view.minZoom, starZoomCap(spread))
  const viewMin = Math.min(view.viewW, view.viewH)
  const fit = spread.reach > 0 ? (TOUR_FILL * viewMin) / spread.reach : cap
  const base = Math.min(cap, Math.max(view.minZoom, TOUR_ZOOM_FLOOR, fit))
  if (!neighbours.some((n) => cutAt(n, base, view))) {
    return base
  }
  for (const factor of NUDGES) {
    const zoom = base * factor
    if (zoom > cap || zoom < view.minZoom) {
      continue
    }
    if (!neighbours.some((n) => cutAt(n, zoom, view))) {
      return zoom
    }
  }
  return base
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

/* The zoom for flying to a galaxy and whether its stars would still be a thin blob there, or undefined when there is no frame or no star to measure. */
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
    neighbours.push({ dx, dy, reach: spreadOf(frame, g.members, there.x, there.y).reach * TOUR_EXTENT })
  }
  const zoom = tourZoom(spread, neighbours, view)
  return { zoom, thin: (spread.wide * zoom) / Math.min(view.viewW, view.viewH) < TOUR_THIN_FILL }
}
