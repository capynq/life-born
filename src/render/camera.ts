import { ART_SCALE } from '../config'
import { scaledExpansion } from '../features/world'
import { DRAW_SCALE, minOrbitGapWorld } from '../systems/drawn'
import { systemReachWorld } from '../systems/reach'
import type { SystemSpec } from '../systems/types'
import { clampToFree, type BoxRect } from './edgeClamp'
import { wrapCoord } from './period'
import { wrapDelta } from '../sim/period'
import { smoothstep, type Point2 } from './flight'

export * from './flight'

export const MAX_PX_PER_WORLD_CSS = 300 / DRAW_SCALE
export const WORLD_RADIUS = scaledExpansion().boundaryRadius
export const WORLD_FIT_FRACTION = 0.9
export const REFERENCE_VIEW_MIN_PX = Math.ceil(800 / ART_SCALE)
export const NEAR_FLOOR_ZOOM = 0.05
export const ZOOM_STEP = 1.25
export const SYSTEM_WORLD_SPAN = 4 * DRAW_SCALE
export const SYSTEM_FADE_FROM_PX = 12 / DRAW_SCALE
export const SYSTEM_FADE_TO_PX = 40 / DRAW_SCALE
export const SYSTEM_SHOWN_ALPHA = 0.5
export const FOLLOW_BLEND_MS = 300
export const FOLLOW_TRANSFER_MS = 600
const MIN_CARRY_WEIGHT = 1e-3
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

/* The zoom at which `reach` world units fill their share of a view `span` art pixels across, or closer where the paths of a system's worlds would else run together. What reaches past the worlds has to fit, and so does the orbit of a wide giant. */
export function frameZoomFor(spec: SystemSpec, reach: number, span: number): number {
  const zoom = (FRAME_FRACTION * span) / Math.max(reach, Number.MIN_VALUE)
  const gap = reach > systemReachWorld(spec) || spec.planets.some((p) => p.wide === true) ? 0 : minOrbitGapWorld(spec)
  return gap > 0 ? Math.max(zoom, SYSTEM_GAP_MIN_PX / gap) : zoom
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
  private liftRows = 0
  private coverRows = 0

  /* The rows a card takes off the bottom of the view: `eased` moves the centre, `settled` sizes the fits, so a fit taken while the centre still moves is already right. ViewRoom is the one caller. The pose stays the world point at the centre of the free part. */
  holdRoom(eased: number, settled: number): void {
    this.liftRows = eased / 2
    this.coverRows = settled
  }

  /* How many rows the centre sits above the middle of the canvas. */
  get lift(): number {
    return this.liftRows
  }

  get covered(): number {
    return this.coverRows
  }

  get centreY(): number {
    return this.viewH / 2 - this.liftRows
  }

  get freeH(): number {
    return this.viewH - this.coverRows
  }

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

  /* The one write of the pose: every move of the camera, from any module, comes through here or a method below built on it. It clamps nothing; each caller keeps its own bounds. */
  place(x: number, y: number, zoom: number = this.zoom): void {
    this.x = x
    this.y = y
    this.zoom = zoom
  }

  zoomTo(zoom: number): void {
    this.place(this.x, this.y, zoom)
  }

  holdPeriodFloor(): void {
    if (this.period > 0 && this.zoom < this.minZoom) {
      this.zoomTo(this.minZoom)
    }
  }

  private fitZoom(): number {
    return this.period > 0 ? Math.max(this.viewW, this.viewH) / this.period : worldFitZoom(Math.min(this.viewW, this.viewH))
  }

  wrapToBox(originX: number, originY: number, period: number): void {
    this.place(wrapCoord(this.x, originX, period), wrapCoord(this.y, originY, period))
  }

  worldToScreenX(wx: number): number {
    return (wx - this.x) * this.zoom + this.viewW / 2
  }

  worldToScreenY(wy: number): number {
    return (wy - this.y) * this.zoom + this.centreY
  }

  screenToWorldX(sx: number): number {
    return (sx - this.viewW / 2) / this.zoom + this.x
  }

  screenToWorldY(sy: number): number {
    return (sy - this.centreY) / this.zoom + this.y
  }

  /* A cap below the current zoom (it drops when the selection changes deep in) never snaps the view out: a wheel out goes on from where the camera is, a wheel in holds. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const wx = this.screenToWorldX(sx)
    const wy = this.screenToWorldY(sy)
    const zoom = Math.min(Math.max(this.maxZoom, Math.min(this.zoom, this.zoom * factor)), Math.max(this.minZoom, this.zoom * factor))
    this.place(wx - (sx - this.viewW / 2) / zoom, wy - (sy - this.centreY) / zoom, zoom)
  }

  panBy(dsx: number, dsy: number): void {
    this.place(this.x - dsx / this.zoom, this.y - dsy / this.zoom)
  }

  pose(): ViewPose {
    return { x: this.x, y: this.y, zoom: this.zoom }
  }

  setPose(pose: ViewPose): void {
    this.place(pose.x, pose.y, Math.min(this.maxZoom, Math.max(this.minZoom, pose.zoom)))
  }

  systemViewZoom(): number {
    return Math.min(this.maxZoom, Math.max(this.minZoom, Math.min(this.viewW, this.freeH) / 2 / SYSTEM_WORLD_SPAN))
  }

  systemFrameZoom(spec: SystemSpec): number {
    if (spec.planets.length === 0 && spec.belts.length === 0) {
      return this.systemViewZoom()
    }
    return Math.min(this.maxZoom, Math.max(this.minZoom, frameZoomFor(spec, systemReachWorld(spec), Math.min(this.viewW, this.freeH))))
  }

  /* Systems are drawn at all: the view is deeper than a galaxy or map view, so there is a way out for Esc to take. */
  inSystemRange(): boolean {
    return systemViewAlpha(this.zoom * ART_SCALE) > 0
  }

  framesSystem(spec: SystemSpec): boolean {
    return this.zoom >= this.systemFrameZoom(spec) * FRAMING_TOLERANCE
  }

  stripZoom(spec?: SystemSpec): number {
    const frame = spec === undefined ? this.systemViewZoom() : this.systemFrameZoom(spec)
    return Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * STRIP_ZOOM_STEP, frame))
  }
}

/* The view steps before the camera is placed each tick, so anything that reads the camera first (an off-screen test,
   a follow offset, a launched flight) must see it carried along with the body it was riding since the last placement. */
export class AttachCarry {
  private key = ''
  private readonly last: Point2 = { x: 0, y: 0 }

  carry(camera: Pick<Camera, 'x' | 'y' | 'place'>, key: string, now: Point2 | null, period: number): void {
    if (key === '' || key !== this.key || now === null) {
      return
    }
    const dx = now.x - this.last.x
    const dy = now.y - this.last.y
    camera.place(camera.x + (period > 0 ? wrapDelta(dx, period) : dx), camera.y + (period > 0 ? wrapDelta(dy, period) : dy))
  }

  /* The same thing under another key. */
  rename(was: string, key: string): void {
    this.key = this.key === was ? key : this.key
  }

  mark(key: string, at: Point2 | null): void {
    this.key = at === null ? '' : key
    if (at !== null) {
      this.last.x = at.x
      this.last.y = at.y
    }
  }
}

/* What the follow was last locked on. Letting go of the follow forgets it, so pressing Follow again is a fresh
   engagement: a target out of view gets the same calm flight as any other jump instead of a snap. */
export class FollowMemory {
  private last: string | null = null

  get key(): string | null {
    return this.last
  }

  set(key: string | null): void {
    this.last = key
  }

  forget(): void {
    this.last = null
  }

  rename(was: string, key: string): void {
    this.last = this.last === was ? key : this.last
  }

  fresh(key: string): boolean {
    return key !== this.last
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
  private targetX = 0
  private targetY = 0
  private weight = 0

  get following(): string {
    return this.key
  }

  follow(key: string, tx: number, ty: number, camera: Camera, nowMs: number, transferMs = FOLLOW_BLEND_MS): void {
    if (key !== this.key) {
      this.spanMs = transferMs
      this.key = key
      this.offX = camera.x - tx
      this.offY = camera.y - ty
      this.startMs = nowMs
    }
    const w = 1 - smoothstep((nowMs - this.startMs) / this.spanMs)
    this.targetX = tx
    this.targetY = ty
    this.weight = w
    camera.place(w > 0 ? tx + this.offX * w : tx, w > 0 ? ty + this.offY * w : ty)
  }

  /* A wheel step that moved the camera: the offset is re-taken from the camera as it now is, so the next frame goes on from it instead of putting the old offset back. A blend that is done holds the target and has no offset to keep. */
  keepOffset(camera: Camera): void {
    if (this.key === '' || this.weight < MIN_CARRY_WEIGHT) {
      return
    }
    this.offX = (camera.x - this.targetX) / this.weight
    this.offY = (camera.y - this.targetY) / this.weight
  }

  release(): void {
    this.key = ''
  }

  rename(was: string, key: string): void {
    this.key = this.key === was ? key : this.key
  }

  adopt(key: string): void {
    this.key = key
    this.offX = 0
    this.offY = 0
    this.startMs = Number.NEGATIVE_INFINITY
  }
}
