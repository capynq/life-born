/* Where a guide sits and which part of its picture it shows (LB-124 guides), as pure functions. A guide sits beside its window and never covers it: right, then left, then above, then below; when none fits (a narrow screen) it docks to the screen edge away from the window. Its picture frame shows the shot at its own size and slides to each step's highlight. */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Size {
  w: number
  h: number
}

export type GuideSide = 'right' | 'left' | 'above' | 'below' | 'dock' | 'centre'

export const GUIDE_GAP_PX = 12
export const GUIDE_EDGE_PX = 8

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/* Spots along one side, nearest the natural one first: the natural spot, then just past each rect to avoid. */
function slides(start: number, size: number, lo: number, hi: number, avoid: readonly Rect[], axis: 'x' | 'y', gap: number): number[] {
  const stops = avoid.flatMap((a) => (axis === 'y' ? [a.y + a.h + gap, a.y - gap - size] : [a.x + a.w + gap, a.x - gap - size]))
  return [start, ...stops].map((v) => Math.round(clamp(v, lo, hi))).sort((a, b) => Math.abs(a - start) - Math.abs(b - start))
}

/* `avoid`: the other windows shown and the live part a step points at outside the window; the guide slides along a side to clear them, and only when no side has a clear spot does it take the first side that fits. */
export function placeGuide(host: Rect | null, panel: Size, view: Size, avoid: readonly Rect[] = [], gap = GUIDE_GAP_PX, edge = GUIDE_EDGE_PX): { x: number; y: number; side: GuideSide } {
  const maxX = Math.max(edge, view.w - panel.w - edge)
  const maxY = Math.max(edge, view.h - panel.h - edge)
  if (host === null) {
    return { x: Math.round(clamp((view.w - panel.w) / 2, edge, maxX)), y: Math.round(clamp((view.h - panel.h) / 2, edge, maxY)), side: 'centre' }
  }
  const sideY = Math.round(clamp(host.y, edge, maxY))
  const alongX = Math.round(clamp(host.x + host.w - panel.w, edge, maxX))
  const sides: { side: GuideSide; fits: boolean; at: (k: number) => { x: number; y: number }; spots: number[] }[] = [
    { side: 'right', fits: host.x + host.w + gap + panel.w <= view.w - edge, at: (y) => ({ x: Math.round(host.x + host.w + gap), y }), spots: slides(sideY, panel.h, edge, maxY, avoid, 'y', gap) },
    { side: 'left', fits: host.x - gap - panel.w >= edge, at: (y) => ({ x: Math.round(host.x - gap - panel.w), y }), spots: slides(sideY, panel.h, edge, maxY, avoid, 'y', gap) },
    { side: 'above', fits: host.y - gap - panel.h >= edge, at: (x) => ({ x, y: Math.round(host.y - gap - panel.h) }), spots: slides(alongX, panel.w, edge, maxX, avoid, 'x', gap) },
    { side: 'below', fits: host.y + host.h + gap + panel.h <= view.h - edge, at: (x) => ({ x, y: Math.round(host.y + host.h + gap) }), spots: slides(alongX, panel.w, edge, maxX, avoid, 'x', gap) },
  ]
  for (const s of sides.filter((c) => c.fits)) {
    for (const k of s.spots) {
      const at = s.at(k)
      const box = { ...at, ...panel }
      if (!overlaps(box, host) && !avoid.some((a) => overlaps(box, a))) {
        return { ...at, side: s.side }
      }
    }
  }
  const first = sides.find((c) => c.fits)
  if (first !== undefined) {
    return { ...first.at(first.spots[0]), side: first.side }
  }
  const awayX = host.x + host.w / 2 > view.w / 2 ? edge : maxX
  return { x: Math.round(awayX), y: sideY, side: 'dock' }
}

/* The slice of a shot (image size `image`) a frame of at most `frame` shows for a highlight `mark`: centred on the mark, inside the image, and starting at the mark's top left when the mark is bigger than the frame; with no mark, the middle. */
export function frameView(image: Size, frame: Size, mark: Rect | null): Rect {
  const w = Math.min(image.w, frame.w)
  const h = Math.min(image.h, frame.h)
  if (mark === null) {
    return { x: Math.round((image.w - w) / 2), y: Math.round((image.h - h) / 2), w, h }
  }
  const x = mark.w > w ? mark.x : mark.x + mark.w / 2 - w / 2
  const y = mark.h > h ? mark.y : mark.y + mark.h / 2 - h / 2
  return { x: Math.round(clamp(x, 0, image.w - w)), y: Math.round(clamp(y, 0, image.h - h)), w, h }
}

/* One frame size per picture, so stepping through a guide does not make the panel jump. */
export function frameSizeOf(image: Size, max: Size): Size {
  return { w: Math.min(image.w, max.w), h: Math.min(image.h, max.h) }
}
