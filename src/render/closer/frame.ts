import { VIEW_H, VIEW_W } from './types'

/* The size of the city picture, one rule for the game and the world lab. The town lives in the core (VIEW_W x VIEW_H city pixels), whose middle rows (TOWN_ROWS) are always on screen whole; the picture is as large as the window needs at the largest whole number of device pixels per city pixel that lets the town fit, and the land, the sea and the sky go on round the core to its edges. Every drawing call counts from the core's top left corner, so a town stands on the same ground in every window (only a shore or a speck cut by the core's rim may differ by a pixel). */
export interface CloserFrame {
  w: number
  h: number
  /* The core's top left corner in the picture. */
  ox: number
  oy: number
}

/* The rows of the core a town really fills with the fields nearest to it: the picture is as large as lets these be seen, and the rim of the core may pass under a card or the edge. */
export const TOWN_ROWS = 214

export const CORE_FRAME: CloserFrame = { w: VIEW_W, h: VIEW_H, ox: 0, oy: 0 }

/* The view in CSS pixels and its device pixels per CSS pixel. `free` is the height above a card: the town fits and centres in it while the picture still reaches the bottom of the view. */
export interface CloserView {
  w: number
  h: number
  dpr: number
  free?: number
}

/* A picture for a view, and where it lies at rest: CSS pixels per city pixel, and its top left corner (0 or less, by under one city pixel). */
export interface PlacedFrame {
  frame: CloserFrame
  scale: number
  left: number
  top: number
}

export function sameFrame(a: CloserFrame, b: CloserFrame): boolean {
  return a.w === b.w && a.h === b.h && a.ox === b.ox && a.oy === b.oy
}

/* Device pixels per city pixel at rest. */
function deviceScale(view: CloserView): number {
  return Math.max(1, Math.floor(Math.min((view.w * view.dpr) / VIEW_W, ((view.free ?? view.h) * view.dpr) / TOWN_ROWS) + 1e-6))
}

export function restScale(view: CloserView): number {
  return deviceScale(view) / view.dpr
}

/* One side of the picture, for a side of the view in device pixels (it may end inside one): the town's centre in the middle of the view as far as the core stays whole on screen, then as many city pixels before and after the core as reach both edges. A view smaller than the core cuts it instead. */
function side(view: number, core: number, centre: number, scale: number, free = view): { size: number; before: number; start: number } {
  const spare = Math.floor(free + 1e-6) - core * scale
  const at = Math.min(Math.max(spare, 0), Math.max(Math.min(spare, 0), Math.round(free / 2 - centre * scale)))
  const before = Math.max(0, Math.ceil(at / scale))
  return { size: before + core + Math.max(0, Math.ceil((Math.ceil(view - 1e-6) - core * scale - at) / scale)), before, start: at - before * scale }
}

/* The picture for a view of a town whose centre is (cx, cy) in the core. */
export function frameFor(view: CloserView, cx: number, cy: number): PlacedFrame {
  const scale = deviceScale(view)
  const x = side(view.w * view.dpr, VIEW_W, cx, scale)
  const y = side(view.h * view.dpr, VIEW_H, cy, scale, (view.free ?? view.h) * view.dpr)
  return { frame: { w: x.size, h: y.size, ox: x.before, oy: y.before }, scale: scale / view.dpr, left: x.start / view.dpr, top: y.start / view.dpr }
}
