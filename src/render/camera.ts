import { ART_SCALE } from '../config'
import { scaledExpansion } from '../features/world'
import { DRAW_SCALE, minOrbitGapWorld } from '../systems/drawn'
import { systemReachWorld } from '../systems/reach'
import type { SystemSpec } from '../systems/types'
import { clampToFree, type BoxRect } from './edgeClamp'
import { wrapCoord } from './period'
import { wrapDelta } from '../sim/period'

export const MAX_PX_PER_WORLD_CSS = 300 / DRAW_SCALE
export const WORLD_RADIUS = scaledExpansion().boundaryRadius
export const WORLD_FIT_FRACTION = 0.9
export const REFERENCE_VIEW_MIN_PX = Math.ceil(800 / ART_SCALE)
export const NEAR_FLOOR_ZOOM = 0.05
export const ZOOM_STEP = 1.25
export const SYSTEM_WORLD_SPAN = 4 * DRAW_SCALE
export const SYSTEM_FADE_FROM_PX = 12 / DRAW_SCALE
export const SYSTEM_FADE_TO_PX = 40 / DRAW_SCALE
export const GLIDE_MS = 600
export const FOLLOW_BLEND_MS = 300
export const FOLLOW_TRANSFER_MS = 600
export const FRAMING_TOLERANCE = 0.95
export const STRIP_ZOOM_STEP = 1.35
export const FRAME_FRACTION = 0.38
export const SYSTEM_GAP_MIN_PX = 2

export interface ViewPose {
  x: number
  y: number
  zoom: number
}

export function worldFitZoom(viewMinPx: number): number {
  return (viewMinPx * WORLD_FIT_FRACTION) / (2 * WORLD_RADIUS)
}

export function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

export function freeFramePose(worldX: number, worldY: number, zoom: number, viewW: number, viewH: number, reachWorld: number, boxes: readonly BoxRect[]): ViewPose {
  const reachPx = Math.max(0, reachWorld * zoom)
  const inset = { left: reachPx, top: reachPx, right: viewW - reachPx, bottom: viewH - reachPx }
  const centre = { x: viewW / 2, y: viewH / 2 }
  const free = inset.right > inset.left && inset.bottom > inset.top ? clampToFree(centre.x, centre.y, inset, boxes, reachPx) : null
  const at = free ?? centre
  return { x: worldX - (at.x - viewW / 2) / zoom, y: worldY - (at.y - viewH / 2) / zoom, zoom }
}

export function systemViewAlpha(pxPerWorld: number): number {
  const t = (pxPerWorld - SYSTEM_FADE_FROM_PX) / (SYSTEM_FADE_TO_PX - SYSTEM_FADE_FROM_PX)
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export class Camera {
  x = 0
  y = 0
  zoom = 1
  viewW = 0
  viewH = 0
  minZoom = worldFitZoom(REFERENCE_VIEW_MIN_PX)
  maxZoom = MAX_PX_PER_WORLD_CSS / ART_SCALE
  period = 0

  setView(w: number, h: number): void {
    this.viewW = w
    this.viewH = h
    this.minZoom = this.fitZoom()
    this.holdPeriodFloor()
  }

  setPeriod(period: number): void {
    if (period === this.period) {
      return
    }
    this.period = period
    this.minZoom = this.fitZoom()
    this.holdPeriodFloor()
  }

  holdPeriodFloor(): void {
    if (this.period > 0 && this.zoom < this.minZoom) {
      this.zoom = this.minZoom
    }
  }

  private fitZoom(): number {
    return this.period > 0 ? Math.max(this.viewW, this.viewH) / this.period : worldFitZoom(Math.min(this.viewW, this.viewH))
  }

  wrapToBox(originX: number, originY: number, period: number): void {
    this.x = wrapCoord(this.x, originX, period)
    this.y = wrapCoord(this.y, originY, period)
  }

  worldToScreenX(wx: number): number {
    return (wx - this.x) * this.zoom + this.viewW / 2
  }

  worldToScreenY(wy: number): number {
    return (wy - this.y) * this.zoom + this.viewH / 2
  }

  screenToWorldX(sx: number): number {
    return (sx - this.viewW / 2) / this.zoom + this.x
  }

  screenToWorldY(sy: number): number {
    return (sy - this.viewH / 2) / this.zoom + this.y
  }

  zoomAt(sx: number, sy: number, factor: number): void {
    const wx = this.screenToWorldX(sx)
    const wy = this.screenToWorldY(sy)
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor))
    this.x = wx - (sx - this.viewW / 2) / this.zoom
    this.y = wy - (sy - this.viewH / 2) / this.zoom
  }

  panBy(dsx: number, dsy: number): void {
    this.x -= dsx / this.zoom
    this.y -= dsy / this.zoom
  }

  pose(): ViewPose {
    return { x: this.x, y: this.y, zoom: this.zoom }
  }

  setPose(pose: ViewPose): void {
    this.x = pose.x
    this.y = pose.y
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, pose.zoom))
  }

  systemViewZoom(): number {
    return Math.min(this.maxZoom, Math.max(this.minZoom, Math.min(this.viewW, this.viewH) / 2 / SYSTEM_WORLD_SPAN))
  }

  systemFrameZoom(spec: SystemSpec): number {
    if (spec.planets.length === 0 && spec.belts.length === 0) {
      return this.systemViewZoom()
    }
    const reach = Math.max(systemReachWorld(spec), Number.MIN_VALUE)
    let zoom = (FRAME_FRACTION * Math.min(this.viewW, this.viewH)) / reach
    const gap = minOrbitGapWorld(spec)
    if (gap > 0) {
      zoom = Math.max(zoom, SYSTEM_GAP_MIN_PX / gap)
    }
    return Math.min(this.maxZoom, Math.max(this.minZoom, zoom))
  }

  framesSystem(spec: SystemSpec): boolean {
    return this.zoom >= this.systemFrameZoom(spec) * FRAMING_TOLERANCE
  }

  stripZoom(spec?: SystemSpec): number {
    const frame = spec === undefined ? this.systemViewZoom() : this.systemFrameZoom(spec)
    return Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * STRIP_ZOOM_STEP, frame))
  }
}

export const FLIGHT_RHO = 1.4
export const FLIGHT_MIN_MS = 1000
export const FLIGHT_MAX_MS = 5000
export const FLIGHT_BASE_MS = 700
export const FLIGHT_MS_PER_S = 320
const PURE_ZOOM_EPS = 1e-9
const DRIFT_RELEASE_FROM = 0.75

export interface FlyEnv {
  period: number
  viewMin: number
  minZoom: number
}

export interface Point2 {
  x: number
  y: number
}

export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function easeOut(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - (1 - c) * (1 - c)
}

export function flightMs(pathLength: number): number {
  return Math.min(FLIGHT_MAX_MS, Math.max(FLIGHT_MIN_MS, FLIGHT_BASE_MS + FLIGHT_MS_PER_S * pathLength))
}

/* van Wijk & Nuij smooth zoom-and-pan: widths w are the world span of the short view side, u1 the travel distance.
   S is the path length in the perceptual metric, so the duration from S is a constant on-screen speed. */
export interface ZoomPath {
  S: number
  u1: number
  w0: number
  w1: number
  r0: number
  rho: number
  pure: boolean
  widest: number
}

export function zoomPath(w0: number, w1: number, u1: number, rho = FLIGHT_RHO): ZoomPath {
  if (!(u1 > PURE_ZOOM_EPS * Math.max(w0, w1))) {
    const S = Math.abs(Math.log(w1 / w0)) / rho
    return { S, u1: 0, w0, w1, r0: 0, rho, pure: true, widest: w1 > w0 ? S : 0 }
  }
  const rho2 = rho * rho
  const b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * u1 * u1) / (2 * w0 * rho2 * u1)
  const b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * u1 * u1) / (2 * w1 * rho2 * u1)
  const r0 = Math.asinh(-b0)
  const r1 = Math.asinh(-b1)
  const S = (r1 - r0) / rho
  return { S, u1, w0, w1, r0, rho, pure: false, widest: Math.min(S, Math.max(0, -r0 / rho)) }
}

export function zoomPathAt(path: ZoomPath, s: number, out: { f: number; w: number }): { f: number; w: number } {
  if (path.S <= 0) {
    out.f = 1
    out.w = path.w1
    return out
  }
  if (path.pure) {
    const k = s / path.S
    out.f = k
    out.w = path.w0 * Math.pow(path.w1 / path.w0, k)
    return out
  }
  const { rho, r0, w0 } = path
  const c0 = Math.cosh(r0)
  out.f = ((w0 / (rho * rho)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0))) / path.u1
  out.w = (w0 * c0) / Math.cosh(rho * s + r0)
  return out
}

export function panPathLength(screens: number): number {
  return zoomPath(1, 1, Math.abs(screens)).S
}

export function zoomPathLength(fromZoom: number, toZoom: number, offsetScreens = 0): number {
  return zoomPath(1, fromZoom / toZoom, Math.abs(offsetScreens)).S
}

export class ViewGlide {
  private running = false
  private startMs = 0
  private from: ViewPose = { x: 0, y: 0, zoom: 1 }
  private instant = false
  private offset: Point2 | null = null
  private origin: Point2 = { x: 0, y: 0 }
  private goalAt: Point2 | null = null
  private anchorAt: Point2 | null = null
  private path: ZoomPath | null = null
  private spanMs = GLIDE_MS
  private resumed = false
  private s = 0
  private readonly at = { f: 0, w: 1 }

  get active(): boolean {
    return this.running
  }

  get durationMs(): number {
    return this.spanMs
  }

  get planned(): boolean {
    return this.path !== null
  }

  get pastWidest(): boolean {
    return this.path !== null && this.s >= this.path.widest
  }

  setInstant(on: boolean): void {
    this.instant = on
  }

  start(from: ViewPose, nowMs: number, anchor: Point2 | null = null): void {
    this.resumed = this.running
    this.from = { x: from.x, y: from.y, zoom: from.zoom }
    this.offset = anchor === null ? null : { x: from.x - anchor.x, y: from.y - anchor.y }
    this.origin = { x: from.x, y: from.y }
    this.anchorAt = anchor === null ? null : { x: anchor.x, y: anchor.y }
    this.goalAt = null
    this.path = null
    this.spanMs = GLIDE_MS
    this.s = 0
    this.startMs = nowMs
    this.running = true
  }

  cancel(): void {
    this.running = false
  }

  step(nowMs: number, goal: ViewPose, env?: FlyEnv, anchor: Point2 | null = null): ViewPose | null {
    if (!this.running) {
      return null
    }
    if (this.instant) {
      this.running = false
      return goal
    }
    if (env === undefined) {
      return this.legacyStep(nowMs, goal)
    }
    const g = this.unwrapGoal(goal, env.period)
    const p0 = this.startPoint(anchor, env.period)
    if (this.path === null) {
      const viewMin = Math.max(env.viewMin, 1e-9)
      this.path = zoomPath(viewMin / this.from.zoom, viewMin / goal.zoom, Math.hypot(g.x - p0.x, g.y - p0.y))
      this.spanMs = flightMs(this.path.S)
    }
    const t = (nowMs - this.startMs) / this.spanMs
    if (t >= 1) {
      this.running = false
      this.s = this.path.S
      return { x: g.x, y: g.y, zoom: goal.zoom }
    }
    const k = this.resumed ? easeOut(t) : smoothstep(t)
    this.s = this.path.S * k
    zoomPathAt(this.path, this.s, this.at)
    const zoom = (Math.max(env.viewMin, 1e-9) / this.at.w) * this.driftFactor(Math.hypot(g.x - p0.x, g.y - p0.y))
    return { x: p0.x + (g.x - p0.x) * this.at.f, y: p0.y + (g.y - p0.y) * this.at.f, zoom: Math.max(env.minZoom, zoom) }
  }

  /* The path is frozen at launch; if the two ends drift apart while flying, widen the view by the same ratio so the
     goal stays in sight, and hand that back over the last quarter so the flight still lands on the planned zoom. */
  private driftFactor(gap: number): number {
    const path = this.path
    if (path === null || path.pure || path.S <= 0 || !(gap > path.u1)) {
      return 1
    }
    const hold = 1 - smoothstep((this.s / path.S - DRIFT_RELEASE_FROM) / (1 - DRIFT_RELEASE_FROM))
    return Math.pow(path.u1 / gap, hold)
  }

  private startPoint(anchor: Point2 | null, period: number): Point2 {
    if (this.offset === null || anchor === null || this.anchorAt === null) {
      return this.origin
    }
    this.anchorAt = this.unwrap(this.anchorAt, anchor, period)
    this.origin = { x: this.anchorAt.x + this.offset.x, y: this.anchorAt.y + this.offset.y }
    return this.origin
  }

  private unwrapGoal(goal: ViewPose, period: number): Point2 {
    this.goalAt = this.goalAt === null ? { x: goal.x, y: goal.y } : this.unwrap(this.goalAt, goal, period)
    return this.goalAt
  }

  private unwrap(last: Point2, next: Point2, period: number): Point2 {
    if (period <= 0) {
      return { x: next.x, y: next.y }
    }
    return { x: last.x + wrapDelta(next.x - last.x, period), y: last.y + wrapDelta(next.y - last.y, period) }
  }

  private legacyStep(nowMs: number, goal: ViewPose): ViewPose {
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / GLIDE_MS))
    const e = easeInOut(t)
    if (t >= 1) {
      this.running = false
    }
    const f = this.from
    return { x: f.x + (goal.x - f.x) * e, y: f.y + (goal.y - f.y) * e, zoom: f.zoom * Math.pow(goal.zoom / f.zoom, e) }
  }
}

/* The view steps before the camera is placed each tick, so anything that reads the camera first (an off-screen test,
   a follow offset, a launched flight) must see it carried along with the body it was riding since the last placement. */
export class AttachCarry {
  private key = ''
  private readonly last: Point2 = { x: 0, y: 0 }

  carry(camera: { x: number; y: number }, key: string, now: Point2 | null, period: number): void {
    if (key === '' || key !== this.key || now === null) {
      return
    }
    const dx = now.x - this.last.x
    const dy = now.y - this.last.y
    camera.x += period > 0 ? wrapDelta(dx, period) : dx
    camera.y += period > 0 ? wrapDelta(dy, period) : dy
  }

  mark(key: string, at: Point2 | null): void {
    this.key = at === null ? '' : key
    if (at !== null) {
      this.last.x = at.x
      this.last.y = at.y
    }
  }
}

export function storedNow(v: number, scaleThen: number, scaleNow: number): number {
  return scaleThen > 0 ? (v * scaleNow) / scaleThen : v
}

export class FollowCentre {
  private key = ''
  private offX = 0
  private offY = 0
  private startMs = 0
  private spanMs = FOLLOW_BLEND_MS

  get following(): string {
    return this.key
  }

  follow(key: string, tx: number, ty: number, camera: Camera, nowMs: number, transferMs = FOLLOW_BLEND_MS): void {
    if (key !== this.key) {
      this.spanMs = this.key === '' ? FOLLOW_BLEND_MS : transferMs
      this.key = key
      this.offX = camera.x - tx
      this.offY = camera.y - ty
      this.startMs = nowMs
    }
    const w = 1 - smoothstep((nowMs - this.startMs) / this.spanMs)
    camera.x = w > 0 ? tx + this.offX * w : tx
    camera.y = w > 0 ? ty + this.offY * w : ty
  }

  release(): void {
    this.key = ''
  }

  adopt(key: string): void {
    this.key = key
    this.offX = 0
    this.offY = 0
    this.startMs = Number.NEGATIVE_INFINITY
  }
}
