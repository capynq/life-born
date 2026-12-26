import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Person } from '../folk/person'
import { HAFT, HEART, LEAF, LEATHER, PAIL, STEEL, STRAWS, WET_INK, WORK } from './roles.constants'

/* Where his sprite stands: its middle, its top row, and which way he looks. */
export interface Stand {
  cx: number
  y: number
  way: number
}

/* So much of one is needed to draw his craft. */
export type Crafty = Pick<Person, 'role' | 'load' | 'bears' | 'does' | 'since' | 'face' | 'gait'> & { looks: { dye: { c: RGB } } }

const box = (p: Screen, x: number, y: number, w: number, h: number, c: RGB): void => {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      p.ink(x + i, y + j, c)
    }
  }
}

/* How far a blow is through: the hammer goes up slowly and comes down at once. */
export function blowOf({ since }: Pick<Person, 'since'>): number {
  const f = (since / WORK.strike.beat) % 1
  return f < WORK.strike.falls ? f / WORK.strike.falls : 0
}

/* A leather apron, and a hammer as long as his arm: upright beside him, or up and down on the anvil. */
function smith(p: Screen, q: Crafty, { cx, y, way }: Stand): void {
  if (q.face !== 'back') {
    const x = q.face === 'side' ? cx + (way > 0 ? 0 : -2) : cx - 1
    box(p, x, y + 5, 3, 7, LEATHER[0])
    box(p, x + (way > 0 ? 2 : 0), y + 6, 1, 6, LEATHER[1])
  }
  const works = q.does === 'strike'
  const a = works ? 0.35 - blowOf(q) * 2 : -1.45
  const [hx, hy] = [cx + way * (works ? 3 : 5), y + (works ? 6 : 9)]
  for (let k = works ? 0 : -3; k <= 7; k++) {
    p.ink(hx + way * Math.cos(a) * k, hy + Math.sin(a) * k, HAFT)
  }
  const [ex, ey] = [Math.round(hx + way * Math.cos(a) * 8), Math.round(hy + Math.sin(a) * 8)]
  box(p, ex - 2, ey - 2, 5, 4, STEEL[1])
  box(p, ex - 2, ey - 2, 5, 1, STEEL[0])
  box(p, ex - 2, ey + 1, 5, 1, STEEL[2])
}

function pail(p: Screen, x: number, y: number, tips = false): void {
  box(p, x - 1, y, 3, 4, PAIL[0])
  box(p, x + 1, y, 1, 4, PAIL[1])
  p.ink(x - 2, y, PAIL[1])
  p.ink(x + 2, y, PAIL[1])
  for (let i = -1; i <= 1; i++) {
    p.ink(x + i, y - (tips ? 0 : 1), WET_INK[i === 0 ? 0 : 1])
  }
}

/* A yoke across both shoulders with a full bucket at each end. */
function carrier(p: Screen, q: Crafty, { cx, y, way }: Stand): void {
  const pours = q.does === 'pour'
  const sway = q.gait > 0 && Math.floor(q.gait * 2) % 2 === 1 ? 1 : 0
  for (let i = -7; i <= 7; i++) {
    p.ink(cx + i, y + 4 + (Math.abs(i) > 5 ? 1 : 0), HAFT)
  }
  for (const side of [-1, 1]) {
    const low = pours && side === way ? 1 : 0
    p.ink(cx + side * 7, y + 6, HAFT)
    p.ink(cx + side * 7, y + 7, HAFT)
    pail(p, cx + side * 7 + (side === way ? low : 0), y + 8 + (side === 1 ? sway : 1 - sway) + low, pours && side === way)
  }
}

/* A wide straw hat with a flower on it, and a basket full of green. */
function gardener(p: Screen, q: Crafty, { cx, y, way }: Stand, dye: RGB): void {
  const low = q.does === 'plant' ? 2 : 0
  const x = cx + (q.does === 'plant' ? way : 0)
  box(p, x - 5, y + 1 + low, 11, 1, STRAWS[1])
  box(p, x - 4, y + low, 9, 1, STRAWS[0])
  box(p, x - 2, y - 2 + low, 5, 2, STRAWS[0])
  const f = { x: x + way * 3, y: y - 2 + low }
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1]]) {
    p.ink(f.x + i, f.y + j, dye)
  }
  p.ink(f.x, f.y, HEART)
  if (low === 0) {
    const b = cx - way * 5
    box(p, b - 2, y + 8, 5, 3, STRAWS[1])
    box(p, b - 1, y + 9, 3, 1, STRAWS[0])
    for (let i = -2; i <= 2; i++) {
      p.ink(b + i, y + 7 - ((i + 2) % 2), LEAF[(i + 2) % 2])
    }
  }
}

/* The tools of his craft, whenever he has nothing else in his hands. */
export function paintRole(p: Screen, q: Crafty, at: Stand): void {
  if (q.load !== null) {
    return
  }
  if (q.role === 'gardener') {
    gardener(p, q, at, q.looks.dye.c)
  } else if (q.role !== null && q.does !== 'sit' && q.bears === null) {
    (q.role === 'smith' ? smith : carrier)(p, q, at)
  }
}
