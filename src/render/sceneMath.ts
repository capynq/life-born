import { Flag, Kind } from '../sim/bodies'
import { MIN_MEMBERS } from '../galaxies/cluster'
import type { Galaxy } from '../galaxies/tracker'
import { NEAR_FLOOR_ZOOM, type Camera } from './camera'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import type { BodyMarker } from './sceneState'
import { giantCorePx, giantPulse, starCorePx } from './stars'
import { lodGrow } from './closeup'
import { HOLE_SHADOW_MAX_PX, holeMapShadowPx } from './holeSize'
import type { BodyView } from './view'
import { SYSTEM_REACH_BOUND_WORLD } from '../systems'

export const FAR_SPACING_PX = 2
export const FAR_BAND_RATIO = 0.6
export const FAR_BRIGHT_MASS = 40
export const BLACK_HOLE_CAP_PX = HOLE_SHADOW_MAX_PX
export const SYSTEM_SCREEN_MARGIN_PX = 4
export const SYSTEM_PAIR_MIN_ALPHA = 0.5
export const FOCUS_DIM = 0.35
export const BORDER_HIDE_SYSTEM_ALPHA = 0.8
const STEP_EDGE = 0.15

export function memberTintOf(galaxies: readonly Galaxy[] | undefined, uid: number | null | undefined): ReadonlySet<number> | undefined {
  if (galaxies === undefined || uid === null || uid === undefined) {
    return undefined
  }
  return galaxies.find((g) => g.uid === uid)?.members
}

export function galaxyBorderFade(systemAlpha: number): number {
  return systemAlpha >= BORDER_HIDE_SYSTEM_ALPHA ? 0 : 1 - systemAlpha
}

export function farZoomOf(galaxies: readonly Galaxy[] | undefined): number {
  if (galaxies === undefined) {
    return 0
  }
  let densest = Infinity
  for (let k = 0; k < galaxies.length; k++) {
    const g = galaxies[k]
    if (g.count < MIN_MEMBERS || g.established === false || g.radius <= 0) {
      continue
    }
    densest = Math.min(densest, Math.sqrt((Math.PI * g.radius * g.radius) / g.count))
  }
  if (densest === Infinity) {
    return 0
  }
  return Math.min(NEAR_FLOOR_ZOOM, FAR_SPACING_PX / densest)
}

export function starLodAlpha(zoom: number, farZoom: number): number {
  if (farZoom <= 0) {
    return 1
  }
  const lo = farZoom * FAR_BAND_RATIO
  const t = Math.min(1, Math.max(0, (zoom - lo) / (farZoom - lo)))
  return t * t * (3 - 2 * t)
}

export function isBrightStar(view: BodyView, i: number): boolean {
  return (view.flags !== undefined && (view.flags[i] & Flag.Giant) !== 0) || (view.mass !== undefined && view.mass[i] >= FAR_BRIGHT_MASS)
}

export function focusDimFor(id: number, focusId: number | undefined): number {
  return focusId === undefined || id === focusId ? 1 : FOCUS_DIM
}

export function otherStarDim(alpha: number): number {
  return 1 - (1 - FOCUS_DIM) * alpha
}

/* A hole's shadow for picking and markers, at least a pixel on the map: radiusPx is its world radius times the zoom (a zoom of 0 reads as 1). */
export function blackHoleRadiusPx(radiusPx: number, zoom = 0): number {
  const scale = zoom > 0 ? zoom : 1
  return Math.max(1, holeMapShadowPx(radiusPx / scale, scale)) * lodGrow(zoom)
}

/* A body's radius on screen: its map size up to Z0, grown past it by lodGrow, so a star or a hole is no longer held at its map cap. */
export function clampedRadiusPx(kind: number, flags: number, radiusPx: number, realTime: number, zoom = 0): number {
  if (kind === Kind.Star) {
    return (flags & Flag.Giant ? giantCorePx(radiusPx, giantPulse(realTime)) : starCorePx(radiusPx)) * lodGrow(zoom)
  }
  if (kind === Kind.BlackHole) {
    return blackHoleRadiusPx(radiusPx, zoom)
  }
  if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
    return lodGrow(zoom)
  }
  return Math.max(1, radiusPx)
}

export function markerPx(marker: BodyMarker, camera: Camera): number {
  return marker.px ?? marker.r * camera.zoom
}

export function markerReachPx(px: number, pad: number, min: number): number {
  return Math.max(min, px + pad)
}

export function systemCollectRadiusPx(zoomPxPerWorld: number): number {
  return SYSTEM_REACH_BOUND_WORLD * zoomPxPerWorld + SYSTEM_SCREEN_MARGIN_PX
}

export function frameHash(x: number, y: number, k: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 2246822519)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

export function stepIndex(ramp: readonly number[], t: number, x: number, y: number, k: number): number {
  const s = Math.min(1, Math.max(0, t)) * (ramp.length - 1)
  const i = Math.min(ramp.length - 2, Math.floor(s))
  const f = s - i
  const edge = f > 1 - STEP_EDGE ? (f - (1 - STEP_EDGE)) / STEP_EDGE : 0
  return edge > frameHash(x, y, k) ? ramp[i + 1] : ramp[i]
}

export function fadeSet(fb: Framebuffer, x: number, y: number, index: number, alpha: number): void {
  if (alpha >= 1 || alpha > bayer(Math.floor(x), Math.floor(y))) {
    fb.set(x, y, index)
  }
}
