import type { RGB } from '../../base/math'
import type { Toward } from '../../hints/cue'

/* The picture of it comes until he stepped aside so often, and its key alone as one crouches until he did `knows` times. The ground beside him is looked over `clear` cells far; one that comes from higher up than `above` has the picture hang under him, out of its way. */
export const ASIDE = { learns: 2, knows: 4, clear: 15, above: -0.3 } as const
/* The film: the world whose hunter it is, the evening on it, how high it leaps, how far its eyes shine and how bright they are in their midst. For each key: where it comes down from its leap, from where, and where he stands and how far he goes; that for `a` is shown the other way round. */
export const LUNGE = { world: 23, night: [16, 18, 44] as RGB, much: 0.32, high: 9, eyes: 9, shine: [255, 250, 205] as RGB } as const
export const PATHS: Readonly<Record<Toward, { from: number; past: number; on: number; him: { x: number; y: number }; goes: number }>> = {
  s: { from: 13, past: 64, on: 25, him: { x: 41, y: 25 }, goes: 13 },
  w: { from: 13, past: 64, on: 37, him: { x: 41, y: 37 }, goes: -15 },
  d: { from: 20, past: 66, on: 21, him: { x: 21, y: 39 }, goes: 21 },
  a: { from: 20, past: 66, on: 21, him: { x: 21, y: 39 }, goes: 21 },
}
