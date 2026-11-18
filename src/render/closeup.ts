import type { Offset } from '../systems/types'
import { easeInOut } from './camera'

export const Z0 = 400
export const R_FILL_FRACTION = 0.42
export const R_FILL_MAX_PX = 200
export const RING_FIT_FRACTION = 0.46
export const CLOSE_FADE_FROM = 3 * Z0
export const CLOSE_FADE_TO = 8 * Z0
export const MOON_MIN_BASE_PX = 0.5
export const MOON_MAX_SHARE_OF_PLANET = 0.5
export const FAMILY_FRAME_FRACTION = 0.38
export const FAMILY_RADIUS_MIN_PX = 10
export const FAMILY_RADIUS_MAX_PX = 40
export const FAMILY_MOONLESS_PX = 24

export interface ClosePoint {
  x: number
  y: number
}

export interface CloseTarget {
  basePx: number
  ringOuter: number
}

export interface CloseFrame {
  starX: number
  starY: number
  focusDx: number
  focusDy: number
  zoom: number
  viewCx: number
  viewCy: number
}

export function bodyWorldRadius(basePx: number): number {
  return basePx / Z0
}

export function bodyRadiusPx(basePx: number, zoom: number): number {
  return zoom <= Z0 ? basePx : bodyWorldRadius(basePx) * zoom
}

export function moonBasePx(planetBasePx: number, moonRadiusEarth: number, planetRadiusEarth: number): number {
  const scaled = (planetBasePx * moonRadiusEarth) / planetRadiusEarth
  return Math.min(MOON_MAX_SHARE_OF_PLANET * planetBasePx, Math.max(MOON_MIN_BASE_PX, scaled))
}

export function moonOrbitWorld(orbitAtZ0Px: number): number {
  return orbitAtZ0Px / Z0
}

export function closeFillPx(artW: number, artH: number, ringOuter: number): number {
  const side = Math.min(artW, artH)
  const fraction = ringOuter > 0 ? Math.min(R_FILL_FRACTION, RING_FIT_FRACTION / ringOuter) : R_FILL_FRACTION
  return Math.min(fraction * side, R_FILL_MAX_PX)
}

export function closeMaxZoom(target: CloseTarget, artW: number, artH: number): number {
  return (closeFillPx(artW, artH, target.ringOuter) * Z0) / target.basePx
}

export function familyZoom(basePx: number, outerOrbitWorld: number, artW: number, artH: number): number {
  const minZoom = (FAMILY_RADIUS_MIN_PX * Z0) / basePx
  const maxZoom = (FAMILY_RADIUS_MAX_PX * Z0) / basePx
  if (!(outerOrbitWorld > 0)) {
    return (FAMILY_MOONLESS_PX * Z0) / basePx
  }
  const orbitZoom = (FAMILY_FRAME_FRACTION * Math.min(artW, artH)) / outerOrbitWorld
  return Math.min(maxZoom, Math.max(minZoom, orbitZoom))
}

export function closeAlpha(zoom: number): number {
  const t = (zoom - CLOSE_FADE_FROM) / (CLOSE_FADE_TO - CLOSE_FADE_FROM)
  const c = Math.min(1, Math.max(0, t))
  return 1 - c * c * (3 - 2 * c)
}

export function closeViewCentre(viewW: number, viewH: number): ClosePoint {
  return { x: Math.round(viewW / 2), y: Math.round(viewH / 2) }
}

export function closeFrameFor(starX: number, starY: number, focus: Offset, zoom: number, viewW: number, viewH: number): CloseFrame {
  const centre = closeViewCentre(viewW, viewH)
  return {
    starX,
    starY,
    focusDx: focus.dx,
    focusDy: focus.dy,
    zoom,
    viewCx: centre.x,
    viewCy: centre.y,
  }
}

export function closeCameraPose(frame: CloseFrame): ClosePoint {
  return { x: frame.starX + frame.focusDx, y: frame.starY + frame.focusDy }
}

export function closeScreenInto(out: ClosePoint, frame: CloseFrame, dx: number, dy: number): ClosePoint {
  out.x = frame.viewCx + (dx - frame.focusDx) * frame.zoom
  out.y = frame.viewCy + (dy - frame.focusDy) * frame.zoom
  return out
}

export type Stop = 'system' | 'family' | 'close'

export interface CloseBody {
  starId: number
  planetIndex: number
  moonIndex: number | null
}

export interface GlidePose {
  x: number
  y: number
  zoom: number
}

export const GLIDE_RATIO_BASE = 8
export const GLIDE_STRETCH_MAX = 2.5

export function lockedMaxZoom(target: CloseTarget | null, artW: number, artH: number): number {
  return target === null ? Z0 : closeMaxZoom(target, artW, artH)
}

export function glideDurationMs(fromZoom: number, toZoom: number, baseMs: number): number {
  const ratio = Math.max(fromZoom / toZoom, toZoom / fromZoom)
  const stretch = Math.log(ratio) / Math.log(GLIDE_RATIO_BASE)
  return baseMs * Math.min(GLIDE_STRETCH_MAX, Math.max(1, stretch))
}

export function closeGlidePose(e: number, from: GlidePose, offX: number, offY: number, toZoom: number, tx: number, ty: number): GlidePose {
  const zoom = from.zoom * Math.pow(toZoom / from.zoom, e)
  const k = 1 - e
  return { x: tx - (offX * k) / zoom, y: ty - (offY * k) / zoom, zoom }
}

export class CloseGlide {
  private running = false
  private startMs = 0
  private spanMs = 1
  private from: GlidePose = { x: 0, y: 0, zoom: 1 }
  private offX = 0
  private offY = 0
  private pending = false
  private toZoom = 1
  private instant = false
  private live = false
  private zoomFrom = 1

  get active(): boolean {
    return this.running
  }

  setInstant(on: boolean): void {
    this.instant = on
  }

  startLive(from: GlidePose, nowMs: number, spanMs: number): void {
    this.from = { x: from.x, y: from.y, zoom: from.zoom }
    this.zoomFrom = from.zoom
    this.offX = 0
    this.offY = 0
    this.pending = true
    this.live = true
    this.startMs = nowMs
    this.spanMs = spanMs
    this.running = true
  }

  stepLive(nowMs: number, ax: number, ay: number, bx: number, by: number, zoomTarget: number, centred = false): GlidePose | null {
    if (!this.running || !this.live) {
      return null
    }
    this.pending = false
    if (this.instant) {
      this.running = false
      return { x: bx, y: by, zoom: zoomTarget }
    }
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / this.spanMs))
    if (t >= 1) {
      this.running = false
    }
    const e = easeInOut(t)
    const zoom = this.zoomFrom * Math.pow(zoomTarget / this.zoomFrom, e)
    if (centred) {
      return { x: bx, y: by, zoom }
    }
    return { x: ax + (bx - ax) * e, y: ay + (by - ay) * e, zoom }
  }

  start(from: GlidePose, tx: number, ty: number, toZoom: number, nowMs: number, baseMs: number, exact = false): void {
    this.live = false
    this.from = { x: from.x, y: from.y, zoom: from.zoom }
    this.offX = (tx - from.x) * from.zoom
    this.offY = (ty - from.y) * from.zoom
    this.pending = true
    this.toZoom = toZoom
    this.startMs = nowMs
    this.spanMs = exact ? baseMs : glideDurationMs(from.zoom, toZoom, baseMs)
    this.running = true
  }

  cancel(): void {
    this.running = false
    this.live = false
  }

  step(nowMs: number, tx: number, ty: number): GlidePose | null {
    if (!this.running) {
      return null
    }
    if (this.instant) {
      this.running = false
      return { x: tx, y: ty, zoom: this.toZoom }
    }
    if (this.pending) {
      this.offX = (tx - this.from.x) * this.from.zoom
      this.offY = (ty - this.from.y) * this.from.zoom
      this.pending = false
    }
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / this.spanMs))
    if (t >= 1) {
      this.running = false
    }
    return closeGlidePose(easeInOut(t), this.from, this.offX, this.offY, this.toZoom, tx, ty)
  }
}

export function stopOf(lockedAbove: boolean, pinned: boolean): Stop {
  if (!lockedAbove) {
    return 'system'
  }
  return pinned ? 'close' : 'family'
}

export function diveStop(stop: Stop): Stop {
  return stop === 'system' ? 'family' : 'close'
}

export function backStop(stop: Stop): Exclude<Stop, 'close'> | null {
  if (stop === 'close') {
    return 'family'
  }
  return stop === 'family' ? 'system' : null
}

export function wheelLockAction(state: { factor: number; zoom: number; hasBody: boolean; followsBody: boolean }): 'enter' | 'blocked' | 'none' {
  if (state.factor <= 1 || state.followsBody || state.zoom < Z0 * (1 - 1e-9)) {
    return 'none'
  }
  return state.hasBody ? 'enter' : 'blocked'
}

export function dropsLock(zoomBefore: number, zoomAfter: number, followsBody: boolean): boolean {
  return followsBody && zoomBefore > Z0 && zoomAfter <= Z0
}

export function lostBodyExit(wasLocked: boolean, nowLocked: boolean, zoom: number): boolean {
  return wasLocked && !nowLocked && zoom > Z0
}

export type DoubleClickTarget = 'planet' | 'moon' | 'star' | 'body' | 'none'

export function doubleClickStep(target: DoubleClickTarget): 'close' | 'dive' | 'ignore' | 'back' {
  if (target === 'planet' || target === 'moon') {
    return 'close'
  }
  if (target === 'star') {
    return 'dive'
  }
  return target === 'none' ? 'back' : 'ignore'
}

export type CardCloseStep = 'leave' | 'glide' | 'step'

export function cardCloseStep(stop: Stop, hasBody: boolean): CardCloseStep {
  if (stop === 'close') {
    return 'leave'
  }
  return hasBody ? 'glide' : 'step'
}

export const CLOSE_TURN_STEP_RAD = 0.05

export function turnedViewLon(viewLon: number, dx: number, radiusPx: number): number {
  return radiusPx > 0 ? viewLon + dx / radiusPx : viewLon
}

export function keyTurn(viewLon: number, direction: 1 | -1): number {
  return viewLon + direction * CLOSE_TURN_STEP_RAD
}

export function settledTurn(viewLon: number, inLock: boolean, gliding: boolean): number {
  return inLock || gliding ? viewLon : 0
}

export interface TipBody {
  starId: number
  planetIndex: number | null
  moonIndex: number | null
}

export function isFocusBody(focus: TipBody | null, starId: number, planetIndex: number | null, moonIndex: number | null): boolean {
  return focus !== null && focus.starId === starId && focus.planetIndex === planetIndex && focus.moonIndex === moonIndex
}

export function hidesFocusTip(focus: TipBody | null, hit: TipBody, gliding: boolean): boolean {
  return gliding && isFocusBody(focus, hit.starId, hit.planetIndex, hit.moonIndex)
}
