import type { Screen } from '../base/screen'

/* One who must stay in sight: where he stands on the picture, half his width and how high he is. */
export interface Body {
  x: number
  y: number
  half: number
  high: number
}

/* A hint with the soft dark about it. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const covers = ({ x, y, w, h }: Box, k: Body): boolean => x < k.x + k.half && x + w > k.x - k.half && y < k.y && y + h > k.y - k.high

const inside = (p: Pick<Screen, 'w' | 'h'>, { x, y, w, h }: Box): boolean => x >= 0 && y >= 0 && x + w <= p.w && y + h <= p.h

/* The nearest place where a hint hides nobody: its own, over their heads, or beside them. */
export function clearOfAll(p: Pick<Screen, 'w' | 'h'>, box: Box, bodies: readonly Body[]): { x: number; y: number } {
  const hit = bodies.filter((k) => covers(box, k))
  const top = Math.min(...hit.map((k) => k.y - k.high)) - box.h
  const right = Math.max(...hit.map((k) => k.x + k.half))
  const left = Math.min(...hit.map((k) => k.x - k.half)) - box.w
  const ways: Box[] = hit.length === 0 ? [] : [{ ...box, y: Math.floor(top) }, { ...box, x: Math.ceil(right) }, { ...box, x: Math.floor(left) }]
  const free = ways.filter((k) => inside(p, k) && !bodies.some((b) => covers(k, b))).sort((a, b) => Math.abs(a.x - box.x) + Math.abs(a.y - box.y) - Math.abs(b.x - box.x) - Math.abs(b.y - box.y))
  return free[0] ?? box
}
