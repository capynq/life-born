import type { Body, Box } from '../hints/near/clear'
import { TAKEN, type Picture } from '../view/clear'
import { RIMS, STAND } from './rounds.constants'

/* The point is in the middle of the foot of what it is of. */
export const bodyOf = ({ x, y, w, h }: Box): Body => ({ x: x + w / 2, y: y + h, half: w / 2, high: h })

const hides = ({ x, y, w, h }: Box, k: Body): boolean => x < k.x + k.half && x + w > k.x - k.half && y < k.y && y + h > k.y - k.high

/* What always stands at the rim of her picture: the keys, the map's button and the pictures of his wish. */
export function rimOf({ w, h }: Picture): Body[] {
  const { corner, wish } = TAKEN
  const { wide, low } = STAND.keys
  return [
    bodyOf({ x: 0, y: 0, w: wide, h: low }),
    bodyOf({ x: w - corner.wide, y: 0, w: corner.wide, h: corner.high }),
    bodyOf({ x: 0, y: h - (w < wish.narrow ? wish.over : wish.high), w: wish.wide, h }),
  ]
}

/* A ring: one that is small is all taken, of a large one only its line. */
export function ringed({ x, y, r }: { x: number; y: number; r: number }): Body[] {
  const { least, parts, thick } = RIMS
  if (r < least) {
    return [{ x, y: y + r + thick, half: r + thick, high: 2 * (r + thick) }]
  }
  const half = r * Math.sin(Math.PI / parts) + thick
  return Array.from({ length: parts }, (_, k) => {
    const a = (k / parts) * Math.PI * 2 - Math.PI / 2
    return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r + half, half, high: 2 * half }
  })
}

/* Into the picture, off its edges. */
export function within({ w, h }: Picture, box: Box): Box {
  const { side, top, foot } = STAND
  const into = (v: number, least: number, most: number): number => Math.max(least, Math.min(most, v))
  return { ...box, x: into(box.x, side, w - side - box.w), y: into(box.y, top, h - foot - box.h) }
}

/* The nearest place where nothing of that is hidden, at most `far` off: its own, or at the edge of what stands there. */
export function roomBy(p: Picture, own: Box, bodies: readonly Body[], far = Infinity): Box | null {
  const box = within(p, own)
  if (!bodies.some((k) => hides(box, k))) {
    return box
  }
  const xs = [box.x, ...bodies.flatMap((k) => [k.x - k.half - box.w, k.x + k.half])]
  const ys = [box.y, ...bodies.flatMap((k) => [k.y - k.high - box.h, k.y])]
  let best: Box | null = null
  let least = far
  for (const x of xs) {
    for (const y of ys) {
      const off = Math.hypot(x - box.x, y - box.y)
      const at = { ...box, x, y }
      const inside = within(p, at)
      if (off < least && inside.x === x && inside.y === y && !bodies.some((k) => hides(at, k))) {
        best = at
        least = off
      }
    }
  }
  return best
}
