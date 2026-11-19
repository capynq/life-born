import { ART_SCALE } from '../config'
import { scaledExpansion } from '../features/world'
import { DRAW_SCALE, minOrbitGapWorld } from '../systems/drawn'
import { systemReachWorld } from '../systems/reach'
import type { SystemSpec } from '../systems/types'
import { clampToFree, type BoxRect } from './edgeClamp'
import { wrapCoord } from './period'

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
export const TRAVEL_OUT_MS = 120
export const TRAVEL_ACROSS_MS = 160
export const TRAVEL_IN_MS = 120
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

export class ViewGlide {
  private running = false
  private startMs = 0
  private from: ViewPose = { x: 0, y: 0, zoom: 1 }
  private instant = false

  get active(): boolean {
    return this.running
  }

  setInstant(on: boolean): void {
    this.instant = on
  }

  start(from: ViewPose, nowMs: number): void {
    this.from = from
    this.startMs = nowMs
    this.running = true
  }

  cancel(): void {
    this.running = false
  }

  step(nowMs: number, goal: ViewPose): ViewPose | null {
    if (!this.running) {
      return null
    }
    if (this.instant) {
      this.running = false
      return goal
    }
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / GLIDE_MS))
    const e = easeInOut(t)
    if (t >= 1) {
      this.running = false
    }
    return {
      x: this.from.x + (goal.x - this.from.x) * e,
      y: this.from.y + (goal.y - this.from.y) * e,
      zoom: this.from.zoom * Math.pow(goal.zoom / this.from.zoom, e),
    }
  }
}

export class FollowCentre {
  private key = ''
  private fromX = 0
  private fromY = 0
  private startMs = 0
  private spanMs = FOLLOW_BLEND_MS

  follow(key: string, tx: number, ty: number, camera: Camera, nowMs: number, transferMs = FOLLOW_BLEND_MS): void {
    if (key !== this.key) {
      this.spanMs = this.key === '' ? FOLLOW_BLEND_MS : transferMs
      this.key = key
      this.fromX = camera.x
      this.fromY = camera.y
      this.startMs = nowMs
    }
    const w = 1 - easeInOut((nowMs - this.startMs) / this.spanMs)
    camera.x = tx + (this.fromX - tx) * w
    camera.y = ty + (this.fromY - ty) * w
  }

  release(): void {
    this.key = ''
  }

  adopt(key: string): void {
    this.key = key
    this.startMs = Number.NEGATIVE_INFINITY
  }
}
