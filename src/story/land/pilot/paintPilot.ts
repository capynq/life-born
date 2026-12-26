import { mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { SunWay } from '../ground/ground'
import { airLegs, leanOf } from '../../leap/airPose'
import { paintDrop, springRows } from '../../leap/paintSprings'
import { FORE } from '../ground/ground.constants'
import type { Here } from '../here'
import { paintHero, taken } from '../near/figure/fineHero'
import type { Hold } from '../near/figure/pose'
import { NearScreen } from '../near/nearScreen'
import { pool } from '../view/pool'
import type { Pilot } from './pilot'
import { BODY, GLASS_LIGHT, INKS, LANTERN, LEGS, NAY, OUTLINE, SHADOW, SUNK, TURNED } from './pilot.constants'
import { FOG, HEAVES, SPENT } from './winded.constants'

const WIDE = 11
const STILL_LEGS = LEGS.side[0].length
/* So many rows of him are head and breast. */
const BREAST = 9

type Ink = (i: number, j: number) => RGB | undefined

/* His arms reach up beside the helmet when he bears something. */
function armInk(side: boolean, i: number, j: number): string | null {
  if (!side && (i < 2 || i > 8)) {
    return j >= -3 && j <= 8 ? (j < -1 ? 'b' : i < 2 ? 'w' : 's') : '.'
  }
  return side && j >= -3 && j <= 7 && (i === 4 || i === 5) && (j < 0 || j > 5) ? (j < -1 ? 'b' : 'w') : null
}

const MIRRORED = TURNED.map((row) => [...row].reverse().join(''))

/* While he shakes his head it looks to one side, ahead, and to the other. */
function bodyOf(q: Pilot): readonly string[] {
  const body = BODY[q.face]
  const turn = Math.round(2 * Math.sin((q.nay / NAY.s) * NAY.turns * Math.PI))
  return turn === 0 || q.nay === 0 ? body : [...(turn < 0 ? MIRRORED : TURNED), ...body.slice(TURNED.length)]
}

/* Bent down over his knees his back rises and falls with his breath. */
const spentOf = (q: Pilot): readonly string[] => (q.heave > 0.5 ? SPENT[q.face].filter((_, j) => j !== HEAVES) : SPENT[q.face])

const GLASS = new Set(['g', 'G', 'l'])

/* The glass of his helmet mists over from within. */
const fogged = (ink: string, fog: number): RGB => (fog > 0.02 && GLASS.has(ink) ? [mix(INKS[ink][0], FOG[0], fog), mix(INKS[ink][1], FOG[1], fog), mix(INKS[ink][2], FOG[2], fog)] : INKS[ink])

function inkOf(q: Pilot, rows: readonly string[], sunk: number): Ink {
  const side = q.face === 'side'
  const lean = leanOf(q)
  return (at, j) => {
    const i = j < BREAST ? at - lean : at
    if (j >= rows.length - sunk || i < 0 || i >= WIDE) {
      return undefined
    }
    const arm = q.arms ? armInk(side, i, j) : null
    if (arm !== null) {
      return INKS[arm]
    }
    return j < 0 ? undefined : fogged(rows[j][q.left && side ? WIDE - 1 - i : i], q.fog)
  }
}

function rowsOf(q: Pilot, legs: readonly string[], bent: boolean): string[] {
  return q.spent ? [...spentOf(q)] : [...bodyOf(q), ...legs.slice(bent ? 2 : 0)]
}

function shadow(p: Screen, x: number, y: number, sun: SunWay): void {
  for (let k = 1; k < 17; k++) {
    const half = k > 11 ? 2 : 1
    for (let e = -half; e <= half; e++) {
      p.ink(x - sun.x * k * 1.15 + e, y - sun.y * k * 0.7 * FORE, SHADOW, 0.34)
    }
  }
}

/* Among trees every other point of him still shows, so that he is never lost. */
const isLost = (here: Here, x: number, y: number, row: number): boolean => here.hides(x, y, row) && (((x + y) & 1) === 0 || !here.leafy(x, y))

/* The pilot where he stands: his shadow, his lamp, himself in an outline, cut off by whatever is nearer. */
export function paintPilot(p: Screen, q: Pilot, here: Here, t: number, hold: Hold | null): void {
  const g = here.ground
  if (g === null) {
    return
  }
  const X = here.x(q.col)
  const Y = here.y(q.row, q.col) - q.climb
  const row = Math.round(q.row)
  const sunk = q.climb > 0 ? 0 : SUNK[here.wet(q.col, q.row)]
  const bent = Math.round(q.bend * 4) > 2
  const legs = q.aloft ? airLegs(q) : LEGS[q.face === 'side' ? 'side' : 'front'][Math.floor(q.gait * 4) % 4]
  const tucked = STILL_LEGS - legs.length
  const rows = rowsOf(q, legs, bent)
  if (q.springs) {
    rows.push(...springRows(rows[rows.length - 1], q))
  }
  const bob = q.gait > 0 && Math.floor(q.gait * 4) % 2 === 1 ? 1 : 0
  const x = Math.round(X) - 5
  const y = Math.round(Y) - rows.length + 1 - tucked - bob + sunk + (bent ? 1 : 0)
  const share = p instanceof NearScreen && p.fine > 1 ? taken(p.close) : 0
  if (q.climb === 0) {
    if (share < 1) {
      shadow(p, X, Y, g.sun)
    }
    pool(p, x + 5, y + rows.length - sunk - 2, 24, LANTERN, 0.3)
  } else if (q.aloft) {
    paintDrop(p, q, here)
  }
  if (share < 1) {
    paintSmall(p, q, here, rows, { x, y, row, sunk })
  }
  if (p instanceof NearScreen && share > 0) {
    paintHero(p, q, here, g.sun, { x: Math.round(X), y: Math.round(Y), sunk, share, t, hold })
  }
  if (q.face !== 'back') {
    p.glow(x + 5 + (q.face === 'side' ? (q.left ? -3 : 3) : 0), y + 4, 9, GLASS_LIGHT, 0.42 * (1 - 0.6 * q.fog) * (1 - 0.6 * share), 4)
  }
}

/* The small drawing of him, an ink a cell. */
function paintSmall(p: Screen, q: Pilot, here: Here, rows: readonly string[], { x, y, row, sunk }: { x: number; y: number; row: number; sunk: number }): void {
  const ink = inkOf(q, rows, sunk)
  for (let j = -4; j <= rows.length; j++) {
    for (let i = -1; i <= WIDE; i++) {
      if (isLost(here, x + i, y + j, row)) {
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
}
