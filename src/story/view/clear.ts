import { clamp, smooth } from '../base/math'

export interface Picture {
  readonly w: number
  readonly h: number
}

/* What stands at the rim of her picture: so wide it is and so high, and from its side on it gives way to a mark within `eases` cells. The keys above and the map's one, the picture of his wish below, which stands over the gauges where the picture is `narrow`, and her sill with the star map's button. */
export const TAKEN = { keys: { wide: 316, high: 32 }, corner: { wide: 36, high: 22 }, wish: { wide: 112, high: 49, narrow: 400, over: 91 }, sill: { half: 117, high: 36 }, eases: 30 } as const

const by = (off: number, wide: number, r: number): number => 1 - smooth(0, TAKEN.eases, off - r - wide)

/* The highest and the lowest a mark so large may stand there. `sill`: how much of hers is up. */
export function roomAt({ w, h }: Picture, x: number, r: number, sill = 1): { top: number; foot: number } {
  const { keys, corner, wish, sill: hers } = TAKEN
  const under = Math.max((w < wish.narrow ? wish.over : wish.high) * by(x, wish.wide, r), hers.high * sill * by(Math.abs(x - w / 2), hers.half, r))
  return { top: r + Math.max(keys.high * by(x, Math.min(keys.wide, w - corner.wide), r), corner.high * by(w - x, corner.wide, r)), foot: h - r - under }
}

/* The nearest place to it where nothing hides a mark so large. */
export function clearOf(l: Picture, x: number, y: number, r: number): { x: number; y: number } {
  const i = clamp(x, r, l.w - r)
  const { top, foot } = roomAt(l, i, r)
  return { x: Math.round(i), y: Math.round(clamp(y, top, foot)) }
}
