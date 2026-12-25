import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { SunWay } from '../ground/ground'
import { FORE } from '../ground/ground.constants'
import type { Here } from '../here'
import { pool } from '../view/pool'
import type { Pilot } from './pilot'
import { BODY, GLASS_LIGHT, INKS, LANTERN, LEGS, OUTLINE, SHADOW, SUNK } from './pilot.constants'

const WIDE = 11

type Ink = (i: number, j: number) => RGB | undefined

/* His arms reach up beside the helmet when he bears something. */
function armInk(side: boolean, i: number, j: number): string | null {
  if (!side && (i < 2 || i > 8)) {
    return j >= -3 && j <= 8 ? (j < -1 ? 'b' : i < 2 ? 'w' : 's') : '.'
  }
  return side && j >= -3 && j <= 7 && (i === 4 || i === 5) && (j < 0 || j > 5) ? (j < -1 ? 'b' : 'w') : null
}

function inkOf(q: Pilot, rows: readonly string[], sunk: number): Ink {
  const side = q.face === 'side'
  return (i, j) => {
    if (j >= rows.length - sunk || i < 0 || i >= WIDE) {
      return undefined
    }
    const arm = q.arms ? armInk(side, i, j) : null
    if (arm !== null) {
      return INKS[arm]
    }
    return j < 0 ? undefined : INKS[rows[j][q.left && side ? WIDE - 1 - i : i]]
  }
}

function shadow(p: Screen, x: number, y: number, sun: SunWay): void {
  for (let k = 1; k < 17; k++) {
    const half = k > 11 ? 2 : 1
    for (let e = -half; e <= half; e++) {
      p.ink(x - sun.x * k * 1.15 + e, y - sun.y * k * 0.7 * FORE, SHADOW, 0.34)
    }
  }
}

/* The pilot where he stands: his shadow, his lamp, himself in an outline, cut off by whatever is nearer. */
export function paintPilot(p: Screen, q: Pilot, here: Here): void {
  const g = here.ground
  if (g === null) {
    return
  }
  const X = here.x(q.col)
  const Y = here.y(q.row, q.col) - q.climb
  const row = Math.round(q.row)
  const sunk = q.climb > 0 ? 0 : SUNK[here.wet(q.col, q.row)]
  const bent = Math.round(q.bend * 4) > 2
  const legs = LEGS[q.face === 'side' ? 'side' : 'front'][Math.floor(q.gait * 4) % 4]
  const rows = [...BODY[q.face], ...legs.slice(bent ? 2 : 0)]
  const bob = q.gait > 0 && Math.floor(q.gait * 4) % 2 === 1 ? 1 : 0
  const x = Math.round(X) - 5
  const y = Math.round(Y) - rows.length + 1 - bob + sunk + (bent ? 1 : 0)
  if (q.climb === 0) {
    shadow(p, X, Y, g.sun)
    pool(p, x + 5, y + rows.length - sunk - 2, 24, LANTERN, 0.3)
  }
  const ink = inkOf(q, rows, sunk)
  for (let j = -4; j <= rows.length; j++) {
    for (let i = -1; i <= WIDE; i++) {
      if (here.hides(x + i, y + j, row)) {
        continue
      }
      const c = ink(i, j)
      if (c !== undefined) {
        p.ink(x + i, y + j, c)
      } else if (j < rows.length - sunk && (ink(i - 1, j) ?? ink(i + 1, j) ?? ink(i, j - 1) ?? ink(i, j + 1)) !== undefined) {
        p.ink(x + i, y + j, OUTLINE, 0.62)
      }
    }
  }
  if (q.face !== 'back') {
    p.glow(x + 5 + (q.face === 'side' ? (q.left ? -3 : 3) : 0), y + 4, 9, GLASS_LIGHT, 0.42, 4)
  }
}
