import { Kind } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import type { BodyView } from './view'
import { starTime } from './starTime'
import { drawHabitableRing, type HabitabilityCache, type SystemSummary } from './planetOverlay'

export const MARK_MAX_DOTS = 3
export const MARK_MIN_ZOOM = 0.1
export const MARK_ORBIT_MIN_PX = 2
export const MARK_ORBIT_SPAN = 3
export const MARK_SPEED_PX_PER_S = 2
export const MARK_ANGULAR_RAD_PER_S = 0.4
const MARK_EDGE_MARGIN_PX = 12
const MARK_PHASE_SALT = 0x51ab
const MARK_THRESHOLD_SALT = 0x7e11
const TWO_PI = Math.PI * 2
const UINT32_RANGE = 4294967296

export interface PlanetMarkOptions {
  realTime: number
  hiddenId?: number | undefined
  highlight?: boolean
}

export function markDotCount(summary: SystemSummary): number {
  return Math.min(summary.planets, MARK_MAX_DOTS)
}

export function markOrbitPx(starId: number, k: number, starPx: number): number {
  return starPx + MARK_ORBIT_MIN_PX + (hash32(starId, k + 1) % MARK_ORBIT_SPAN)
}

export function markAngle(starId: number, k: number, count: number, orbitPx: number, realTime: number): number {
  const phase = (hash32(starId, MARK_PHASE_SALT) / UINT32_RANGE) * TWO_PI
  const spread = (k * TWO_PI) / count
  const omega = Math.min(MARK_ANGULAR_RAD_PER_S, MARK_SPEED_PX_PER_S / orbitPx)
  return phase + spread + omega * realTime
}

export function markThreshold(starId: number, k: number): number {
  return (hash32(starId, MARK_THRESHOLD_SALT + k) & 0xff) / 256
}

export function drawPlanetMarks(fb: Framebuffer, view: BodyView, camera: Camera, cache: HabitabilityCache, fade: number, opts: PlanetMarkOptions = { realTime: 0 }): void {
  if (fade <= 0 || camera.zoom < MARK_MIN_ZOOM) {
    return
  }
  const time = starTime(opts.realTime)
  const vw = camera.viewW
  const vh = camera.viewH
  for (let i = 0; i < view.count; i++) {
    if (view.kind[i] !== Kind.Star) {
      continue
    }
    const starId = view.id ? view.id[i] : i
    if (starId === opts.hiddenId) {
      continue
    }
    const summary = cache.get(starId)
    if (summary === undefined || summary.planets === 0) {
      continue
    }
    const sx = camera.worldToScreenX(view.x[i])
    const sy = camera.worldToScreenY(view.y[i])
    if (sx < -MARK_EDGE_MARGIN_PX || sx > vw + MARK_EDGE_MARGIN_PX || sy < -MARK_EDGE_MARGIN_PX || sy > vh + MARK_EDGE_MARGIN_PX) {
      continue
    }
    const starPx = Math.max(1, view.radius[i] * camera.zoom)
    const count = markDotCount(summary)
    for (let k = 0; k < count; k++) {
      if (fade <= markThreshold(starId, k)) {
        continue
      }
      const orbit = markOrbitPx(starId, k, starPx)
      const angle = markAngle(starId, k, count, orbit, time)
      const colour = summary.habitable > 0 && k === 0 ? C.grass : C.slate
      fb.set(Math.round(sx + Math.cos(angle) * orbit), Math.round(sy + Math.sin(angle) * orbit), colour)
    }
    if (opts.highlight === true && summary.habitable > 0) {
      drawHabitableRing(fb, sx, sy, starPx, fade)
    }
  }
}
