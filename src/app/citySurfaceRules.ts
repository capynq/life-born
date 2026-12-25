import type { PlacedFrame } from '../render/closer/frame'
import { VIEW_W } from '../render/closer/types'
import { BACKDROP_FROM, BACKDROP_MAX, IMAGE_FADE_UNTIL, START_ART_PX, SURFACE_ENTER_AT, SURFACE_FROM, SURFACE_SPAN, TOWN_PICK_ART } from './citySurface.constants'

/* The surface level's rules (LB-133 step 5), pure: when the wheel goes on into a city, how a notch moves the depth, which town is under the pointer, where the city picture sits for a depth, and night from the light on the site. The depth runs from 0 (the globe) to 1 (the city fills the view). */

/* The wheel goes on into a city: a wheel-in, the camera at the globe's closest stop, and a town of the watched world under the pointer. */
export function entersSurface(factor: number, zoom: number, maxZoom: number, town: number | null): boolean {
  return factor > 1 && town !== null && zoom >= maxZoom * SURFACE_ENTER_AT
}

/* One wheel step on the depth: the same log scale as the camera's zoom, SURFACE_SPAN from the globe to the city. */
export function depthAfter(depth: number, factor: number): number {
  return Math.min(1, Math.max(0, depth + Math.log(factor) / Math.log(SURFACE_SPAN)))
}

/* A glide of the depth toward its goal over `ms`, at a fixed pace. */
export function glideDepth(depth: number, goal: number, dtMs: number, ms: number): number {
  const step = ms > 0 ? dtMs / ms : 1
  return goal > depth ? Math.min(goal, depth + step) : Math.max(goal, depth - step)
}

export function isSurface(depth: number): boolean {
  return depth >= SURFACE_FROM
}

/* Whether the city's picture has taken the place of the globe: from here on the globe behind it is veiled, before it is still plainly seen. */
export function coversGlobe(depth: number): boolean {
  return depth > BACKDROP_FROM
}

export interface TownSpot {
  region: number
  x: number
  y: number
  front: boolean
  ruin: boolean
  /* The light on the site (the globe's shading): below 0 the night side. */
  lit?: number
}

/* The town a view most likely goes into: the one on the near side closest to the middle, a ruin only when there is no other. */
export function middleTown(spots: readonly TownSpot[], x: number, y: number): TownSpot | null {
  let best: TownSpot | null = null
  let least = Infinity
  for (const s of spots) {
    const far = Math.hypot(s.x - x, s.y - y) + (s.ruin ? 1e4 : 0)
    if (s.front && far < least) {
      best = s
      least = far
    }
  }
  return best
}

/* The town under a point (art pixels): the nearest mark on the globe's near side within the pick reach, a living town before a ruin at the same spot. */
export function townUnder(spots: readonly TownSpot[], ax: number, ay: number, reach = TOWN_PICK_ART): TownSpot | null {
  let best: TownSpot | null = null
  let bestD = Infinity
  for (const t of spots) {
    if (!t.front) {
      continue
    }
    const d = Math.hypot(t.x - ax, t.y - ay) + (t.ruin ? 0.5 : 0)
    if (d <= reach && d < bestD) {
      best = t
      bestD = d
    }
  }
  return best
}

export interface CityPose {
  scale: number
  left: number
  top: number
  image: number
  backdrop: number
}

const ease = (t: number): number => t * t * (3 - 2 * t)

/* Where the city picture sits for a depth (CSS pixels): its centre of town (cx, cy in the core) starts on the town's mark on the globe (anchor) with the core at about the mark's size, and grows on the zoom's log scale to the picture's place at rest, where it fills the view; it fades in over the first notches while the globe behind it is veiled. `art` is the game's CSS pixels per art pixel. */
export function cityPose(depth: number, anchor: { x: number; y: number }, placed: PlacedFrame, art: number, cx: number, cy: number): CityPose {
  const rest = placed.scale
  const start = Math.min(rest, (START_ART_PX * art) / VIEW_W)
  const scale = depth >= 1 ? rest : start * Math.pow(rest / start, depth)
  const e = ease(depth)
  const mx = cx + placed.frame.ox
  const my = cy + placed.frame.oy
  const px = anchor.x + (placed.left + mx * rest - anchor.x) * e
  const py = anchor.y + (placed.top + my * rest - anchor.y) * e
  return {
    scale,
    left: depth >= 1 ? placed.left : px - mx * scale,
    top: depth >= 1 ? placed.top : py - my * scale,
    image: Math.min(1, depth / IMAGE_FADE_UNTIL),
    backdrop: BACKDROP_MAX * Math.min(1, Math.max(0, (depth - BACKDROP_FROM) / (1 - BACKDROP_FROM))),
  }
}

/* How far the globe's rotation (turns) has moved from where it was when the city was entered, wrapped to half a turn either way: the view turns back by it, so the city stays where it was entered. */
export function turnDrift(now: number, at: number): number {
  const d = now - at
  return d - Math.round(d)
}

/* The year a world's towns are read at: a world without people stands still at its last tick, but its ruins go on ageing. */
export function yearOn(row: { ended: number; year: number }, civYear: number): number {
  return row.ended >= 0 ? Math.max(row.year, civYear) : row.year
}
