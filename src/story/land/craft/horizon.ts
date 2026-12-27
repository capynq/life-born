import { clamp, mix, smooth } from '../../base/math'
import type { Ground } from '../ground/ground'
import { FACE, FLEES, SWELLS } from '../land.constants'
import type { View } from '../view/groundView'

/* How far it is from a place of the picture to its farthest corner. */
const farthest = (x: number, y: number, w: number, h: number): number => Math.hypot(Math.max(x, w - x), Math.max(y, h - y))

/* The world as it lies under her at `q`: before the first of the ground is seen its rim is out of the picture, wherever on the disc she comes down, for beside the ground there must be no space. A small world swells more for that, and the middle of any comes nearer under her. `u, v` is the place she hangs over, in its radii. */
export function horizonAt(q: number, from: number, { sx, sy }: Pick<View, 'sx' | 'sy'>, { u, v }: { u: number; v: number }, { w, h }: { w: number; h: number }): { x: number; y: number; r: number } {
  const clear = farthest(sx, sy, w, h) + FLEES.over
  const grown = smooth(0, SWELLS, FLEES.by)
  const deep = Math.max(FACE.deep, from * Math.exp(Math.log(clear / from) / grown))
  const r = from * Math.exp(Math.log(deep / from) * smooth(0, SWELLS, q))
  const off = Math.hypot(u, v)
  const near = Math.min(off, Math.max(0, 1 - clear / r))
  const share = off === 0 ? 0 : mix(off, near, smooth(FLEES.from, FLEES.by, q)) / off
  return { x: sx - u * share * r, y: sy - v * share * r, r }
}

/* Rounding must not show the cell before the first one. */
const SLIP = 0.01

/* Where `c` of `all` lies on `size` cells when it would lie at `s`, so that neither end comes into the picture; little by little where there is room for that. */
function held(s: number, c: number, all: number, size: number, z: number): number {
  const room = all * z - size
  return room <= 0 ? s : mix(s, clamp(s, size - (all - c) * z + SLIP, c * z - SLIP), smooth(0, FLEES.room, room))
}

/* The picture gives way so that no side of the ground comes into it as it draws back. */
export function keepIn(view: View, ground: Ground | null, w: number, h: number): void {
  if (ground !== null) {
    view.sx = held(view.sx, view.cx, ground.w, w, view.z)
    view.sy = held(view.sy, view.cy, ground.h, h, view.z)
  }
}
