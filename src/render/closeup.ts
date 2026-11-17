import type { Offset } from '../systems/types'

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
