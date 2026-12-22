import type { Offset } from '../systems/types'
import { smoothstep } from './camera'

export const Z0 = 400
export const R_FILL_FRACTION = 0.42
export const R_FILL_MAX_PX = 200
export const DEEP_FILL_FRACTION = 1
export const DEEP_MAX_PX = 240
export const RING_FIT_FRACTION = 0.46
export const CLOSE_FADE_FROM = 3 * Z0
export const CLOSE_FADE_TO = 8 * Z0
export const MOON_MIN_BASE_PX = 0.06
export const MOON_MAX_SHARE_OF_PLANET = 1
export const FAMILY_FRAME_FRACTION = 0.38
export const FAMILY_RADIUS_MIN_PX = 10
export const FAMILY_RADIUS_MAX_PX = 40
export const FAMILY_MOONLESS_PX = 24
export const SIZE_REF_PX = 6
export const END_MIN_SHARE = 0.3
export const FADE_IN_TO = 2 * Z0

export interface ClosePoint {
  x: number
  y: number
}

export interface CloseTarget {
  basePx: number
  ringOuter: number
  fixedPx?: number
  deepPx?: number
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

/* Past Z0 every body grows with the zoom from its map size, the same law as bodyRadiusPx. */
export function lodGrow(zoom: number): number {
  return zoom > Z0 ? zoom / Z0 : 1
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

/* How much of the fill disc a body ends at: a square-root law of its map size, so a moon, an Earth, a giant planet and a star end at different sizes in the order of their true sizes. */
export function endShare(basePx: number): number {
  return Math.min(1, Math.max(END_MIN_SHARE, Math.sqrt(basePx / SIZE_REF_PX)))
}

export function closeEndPx(target: CloseTarget, artW: number, artH: number): number {
  return target.fixedPx === undefined ? closeFillPx(artW, artH, target.ringOuter) * endShare(target.basePx) : Math.min(target.fixedPx, closeFillPx(artW, artH, target.ringOuter))
}

/* Where Enter frames a body of its own and where its own look fades in: the fill size above. */
export function closeFrameZoom(target: CloseTarget, artW: number, artH: number): number {
  return (closeEndPx(target, artW, artH) * Z0) / target.basePx
}

/* How far the wheel may go (LB-122): past the frame, until the body is DEEP_FILL_FRACTION of the short view side at its size share, never past DEEP_MAX_PX, the radius a whole-disc globe or star sprite is rendered at within the frame budget. A body framed at a fixed size goes on to its own `deepPx` (a white dwarf, a neutron star), or keeps its frame as its cap (a hole, whose lens tables are built per size). A `deepPx` on any other body caps it lower (a swarmed star, whose plates reach DEEP_MAX_PX first). */
export function deepEndPx(target: CloseTarget, artW: number, artH: number): number {
  const frame = closeEndPx(target, artW, artH)
  if (target.fixedPx !== undefined) {
    return target.deepPx === undefined ? frame : Math.max(frame, Math.min(target.deepPx, DEEP_MAX_PX))
  }
  return Math.max(frame, Math.min(target.deepPx ?? DEEP_MAX_PX, Math.min(DEEP_MAX_PX, DEEP_FILL_FRACTION * Math.min(artW, artH)) * endShare(target.basePx)))
}

export function closeMaxZoom(target: CloseTarget, artW: number, artH: number): number {
  return (deepEndPx(target, artW, artH) * Z0) / target.basePx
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

/* What appears only past Z0 (a planet's moons and their rings) fades in over one shared ramp instead of dropping in. */
export function fadeIn(zoom: number): number {
  const t = Math.min(1, Math.max(0, (zoom - Z0) / (FADE_IN_TO - Z0)))
  return t * t * (3 - 2 * t)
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

/* A close frame moved by the camera's offset from its focus (screen px): the focus lands on the pixel the map rounds the same point to, round(view/2 + shift), so the hand-over from the map disc to the close-up moves nothing (LB-122). */
export function shiftFrame(frame: CloseFrame, viewW: number, viewH: number, shiftX: number, shiftY: number): CloseFrame {
  frame.viewCx = Math.round(viewW / 2 + shiftX)
  frame.viewCy = Math.round(viewH / 2 + shiftY)
  return frame
}

export function closeCameraPose(frame: CloseFrame): ClosePoint {
  return { x: frame.starX + frame.focusDx, y: frame.starY + frame.focusDy }
}

export function closeScreenInto(out: ClosePoint, frame: CloseFrame, dx: number, dy: number): ClosePoint {
  out.x = frame.viewCx + (dx - frame.focusDx) * frame.zoom
  out.y = frame.viewCy + (dy - frame.focusDy) * frame.zoom
  return out
}

export type Stop = 'system' | 'close'

export interface CloseBody {
  starId: number
  planetIndex: number | null
  moonIndex: number | null
  /* LB-129: the row key of an impactor aimed at planetIndex, when the body is the comet itself. */
  comet?: number
}

export type WorldBody = CloseBody & { planetIndex: number }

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
  private wheel = 1

  get active(): boolean {
    return this.running
  }

  /* The end zoom the glide was started for, before the wheel. */
  get baseZoom(): number {
    return this.toZoom
  }

  /* A wheel turned during the glide (LB-126): as ViewGlide.scaleBy, the zoom is scaled about the glide's target from now to the end, so the target keeps its path on screen. */
  scaleBy(factor: number, min: number, max: number): void {
    this.wheel = Math.min(max, Math.max(min, this.wheel * factor))
  }

  setInstant(on: boolean): void {
    this.instant = on
  }

  start(from: GlidePose, tx: number, ty: number, toZoom: number, nowMs: number, baseMs: number, exact = false): void {
    this.from = { x: from.x, y: from.y, zoom: from.zoom }
    this.offX = (tx - from.x) * from.zoom
    this.offY = (ty - from.y) * from.zoom
    this.pending = true
    this.toZoom = toZoom
    this.startMs = nowMs
    this.spanMs = exact ? baseMs : glideDurationMs(from.zoom, toZoom, baseMs)
    this.running = true
    this.wheel = 1
  }

  cancel(): void {
    this.running = false
  }

  /* A glide launched between frames starts from the pose of the last frame; the camera carried since then, when given,
     moves the start with it, so a body that orbits thousands of px per frame at deep zoom does not lurch on the first step. */
  step(nowMs: number, tx: number, ty: number, carried?: { x: number; y: number }): GlidePose | null {
    if (!this.running) {
      return null
    }
    if (this.instant) {
      this.running = false
      return { x: tx, y: ty, zoom: this.toZoom * this.wheel }
    }
    if (this.pending) {
      if (carried !== undefined) {
        this.from.x = carried.x
        this.from.y = carried.y
      }
      this.offX = (tx - this.from.x) * this.from.zoom
      this.offY = (ty - this.from.y) * this.from.zoom
      this.pending = false
    }
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / this.spanMs))
    if (t >= 1) {
      this.running = false
    }
    const pose = closeGlidePose(smoothstep(t), this.from, this.offX, this.offY, this.toZoom, tx, ty)
    const k = this.wheel
    return k === 1 ? pose : { x: tx + (pose.x - tx) / k, y: ty + (pose.y - ty) / k, zoom: pose.zoom * k }
  }
}

/* Which body the wheel grows past Z0 when none is grown yet: the body the pointer is on, else the selected one; with neither the zoom stays at Z0. */
export function wheelSubject<B>(state: { factor: number; zoom: number; deep: boolean; selected: B | null; pointed: B | null }): B | null {
  if (state.factor <= 1 || state.deep || state.zoom < Z0 * (1 - 1e-9)) {
    return null
  }
  return state.pointed ?? state.selected
}

/* Deep in, a wheel in over a drawn body other than the subject hands that body the subject, so the zoom goes on into it under the pointer; not when the body would already be past its own end size. */
export function wheelHandoff(state: { factor: number; zoom: number; pointed: CloseBody | null; current: CloseBody | null; roomOf: (b: CloseBody) => number }): boolean {
  const { pointed, current } = state
  if (state.factor <= 1 || state.zoom <= Z0 || pointed === null) {
    return false
  }
  const same = current !== null && current.starId === pointed.starId && current.planetIndex === pointed.planetIndex && current.moonIndex === pointed.moonIndex
  return !same && state.roomOf(pointed) >= state.zoom
}

export function dropsLock(zoomBefore: number, zoomAfter: number, deep: boolean): boolean {
  return deep && zoomBefore > Z0 && zoomAfter <= Z0
}

export function lostBodyExit(wasLocked: boolean, nowLocked: boolean, zoom: number): boolean {
  return wasLocked && !nowLocked && zoom > Z0
}

export type DoubleClickTarget = 'planet' | 'moon' | 'star' | 'body' | 'none'

export function doubleClickStep(target: DoubleClickTarget): 'frame' | 'ignore' | 'back' {
  if (target === 'none') {
    return 'back'
  }
  return target === 'body' ? 'ignore' : 'frame'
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
