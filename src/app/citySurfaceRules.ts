import { VIEW_H, VIEW_W } from '../render/closer/types'
import { BACKDROP_FROM, BACKDROP_MAX, IMAGE_FADE_UNTIL, NIGHT_FROM, NIGHT_FULL, START_ART_PX, SURFACE_ENTER_AT, SURFACE_FROM, SURFACE_SPAN, TOWN_PICK_ART } from './citySurface.constants'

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

export interface TownSpot {
  region: number
  x: number
  y: number
  front: boolean
  ruin: boolean
  /* The light on the site (the globe's shading): below 0 the night side. */
  lit?: number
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

/* The picture's size at rest, in CSS pixels per city pixel: the most whole device pixels per city pixel that fit the view. */
export function restScale(viewW: number, viewH: number, dpr: number): number {
  const device = Math.max(1, Math.floor(Math.min((viewW * dpr) / VIEW_W, (viewH * dpr) / VIEW_H)))
  return device / dpr
}

export interface CityPose {
  scale: number
  left: number
  top: number
  image: number
  backdrop: number
}

const ease = (t: number): number => t * t * (3 - 2 * t)

/* Where the city picture sits for a depth (CSS pixels): its centre of town (cx, cy in city pixels) starts on the town's mark on the globe (anchor) at about the mark's size, and grows on the zoom's log scale to the rest size, centred in the view; it fades in over the first notches while the globe behind it is veiled. At depth 1 the picture lies on whole device pixels. */
export function cityPose(depth: number, anchor: { x: number; y: number }, view: { w: number; h: number; dpr: number; art: number }, cx: number, cy: number): CityPose {
  const rest = restScale(view.w, view.h, view.dpr)
  const start = Math.min(rest, (START_ART_PX * view.art) / VIEW_W)
  const scale = start * Math.pow(rest / start, depth)
  const e = ease(depth)
  const restLeft = Math.round(((view.w - VIEW_W * rest) / 2) * view.dpr) / view.dpr
  const restTop = Math.round(((view.h - VIEW_H * rest) / 2) * view.dpr) / view.dpr
  const px = anchor.x + (restLeft + cx * rest - anchor.x) * e
  const py = anchor.y + (restTop + cy * rest - anchor.y) * e
  return {
    scale,
    left: depth >= 1 ? restLeft : px - cx * scale,
    top: depth >= 1 ? restTop : py - cy * scale,
    image: Math.min(1, depth / IMAGE_FADE_UNTIL),
    backdrop: BACKDROP_MAX * Math.min(1, Math.max(0, (depth - BACKDROP_FROM) / (1 - BACKDROP_FROM))),
  }
}

/* Night at the site from the light on it (the globe's own shading: 1 the star overhead, below 0 the night side). */
export function nightOfLight(lit: number): number {
  return Math.min(1, Math.max(0, (NIGHT_FROM - lit) / (NIGHT_FROM - NIGHT_FULL)))
}

/* A slow day and night over `cycle` running seconds, for a view with no lit globe to read. */
export function nightOfCycle(seconds: number, cycle: number): number {
  const k = 0.5 - 0.5 * Math.cos((seconds / cycle) * Math.PI * 2)
  return Math.min(1, Math.max(0, (k - 0.3) / 0.4))
}

/* How far the globe's rotation (turns) has moved from where it was when the city was entered, wrapped to half a turn either way: the view turns back by it, so the city stays where it was entered. */
export function turnDrift(now: number, at: number): number {
  const d = now - at
  return d - Math.round(d)
}
