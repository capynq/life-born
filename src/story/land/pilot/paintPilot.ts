import { mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { SunWay } from '../ground/ground'
import { airLegs, leanOf } from '../../leap/airPose'
import { paintDrop, springRows } from '../../leap/paintSprings'
import { GLAD } from '../../hurt/hurt.constants'
import { marked } from '../../hurt/look'
import { struckOn, thrown } from '../../hurt/paint/moment'
import { FORE } from '../ground/ground.constants'
import type { Here } from '../here'
import { paintHero, taken } from '../near/figure/fineHero'
import type { Hold } from '../near/figure/pose'
import { NearScreen } from '../near/nearScreen'
import { pool } from '../view/pool'
import { earInk, masked } from '../../suit/look/small'
import { paintCollar, paintSmallCloak } from '../../suit/look/smallCloak'
import { EYE_LIGHT } from '../../suit/suit.constants'
import { shaken } from './nay'
import type { Pilot, Tells } from './pilot'
import { ASTRIDE, BODY, GLASS_LIGHT, INKS, LANTERN, LEGS, OUTLINE, SHADOW, SUNK } from './pilot.constants'
import { FOG, HEAVES, SPENT } from './winded.constants'

const WIDE = 11
const STILL_LEGS = LEGS.side[0].length
/* So many rows of him are head and breast. */
const BREAST = 9

/* One arm of his from the side, by the row it begins in: over his eyes, on her side, at his throat. */
const SAYS: Readonly<Record<Tells, Readonly<Record<number, string>>>> = {
  sight: { 2: '.......bbb.', 3: '........sw.', 4: '........sw.', 5: '.......sw..', 6: '......sww..', 7: '.....ssw...', 8: '....ssw....' },
  pat: { 7: '........bb.', 8: '....ssswwb.', 9: '....sssw...' },
  throat: { 6: '......bbb..', 7: '......bbw..', 8: '.......sw..', 9: '....sssww..', 10: '....ssss...' },
}

type Ink = (i: number, j: number) => RGB | undefined

/* His arms reach up beside the helmet when he bears something. */
function armInk(side: boolean, i: number, j: number): string | null {
  if (!side && (i < 2 || i > 8)) {
    return j >= -3 && j <= 8 ? (j < -1 ? 'b' : i < 2 ? 'w' : 's') : '.'
  }
  return side && j >= -3 && j <= 7 && (i === 4 || i === 5) && (j < 0 || j > 5) ? (j < -1 ? 'b' : 'w') : null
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
    const arm = q.arms || q.suit?.spread === true ? armInk(side, i, j) : null
    if (arm !== null) {
      return INKS[arm]
    }
    const says = side && q.telling > 0.5 && q.tells !== null ? SAYS[q.tells][j]?.[q.left ? WIDE - 1 - i : i] : undefined
    if (says !== undefined && says !== '.') {
      return INKS[says]
    }
    return j < 0 ? earInk(q, q.left && side ? WIDE - 1 - i : i, j) : fogged(rows[j][q.left && side ? WIDE - 1 - i : i], q.fog)
  }
}

function rowsOf(q: Pilot, legs: readonly string[], bent: boolean): string[] {
  const seen = q.hurts?.seen ?? null
  const low = q.spent || q.down > 0
  return [...masked(low ? marked(spentOf(q), q.face, seen, true) : marked([...shaken(BODY[q.face], q.nay), ...legs.slice(bent ? 2 : 0)], q.face, seen), q, low)]
}

/* He bends over something, or a blow throws him together. */
const isBent = (q: Pilot): boolean => Math.round(Math.max(q.bend, q.hurts?.flinch ?? 0) * 4) > 2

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
  const X = here.x(q.col) + thrown(q)
  const Y = here.y(q.row, q.col) - q.climb - q.hop
  const row = Math.round(q.row)
  const sunk = q.climb > 0 ? 0 : SUNK[here.wet(q.col, q.row)]
  const bent = isBent(q)
  const legs = q.sits ? ASTRIDE[q.face === 'side' ? 'side' : 'front'] : q.aloft ? airLegs(q) : LEGS[q.face === 'side' ? 'side' : 'front'][Math.floor(q.gait * 4) % 4]
  const tucked = STILL_LEGS - legs.length
  const rows = rowsOf(q, legs, bent)
  if (q.springs && !q.sits) {
    rows.push(...springRows(rows[rows.length - 1], q))
  }
  const frame = Math.floor(q.gait * 4) % 4
  /* Over the hurt leg he sinks. */
  const bob = frame === 1 ? 1 : frame === 3 ? (q.lame > 0 ? -1 : 1) : 0
  const x = Math.round(X) - 5
  const y = Math.round(Y) - rows.length + 1 - tucked - bob + sunk + (bent ? 1 : 0)
  const share = p instanceof NearScreen && p.fine > 1 ? taken(p.close) : 0
  if (q.climb === 0) {
    if (share < 1) {
      shadow(p, X, Y + q.hop, g.sun)
    }
    const well = q.hurts?.well ?? 0
    pool(p, x + 5, y + rows.length - sunk - 2, 24 + GLAD.wide * well, LANTERN, 0.3 + GLAD.light * well)
  } else if (q.aloft) {
    paintDrop(p, q, here)
  }
  if (share < 1) {
    paintLittle(p, q, here, rows, { x, y, row, sunk })
  }
  if (p instanceof NearScreen && share > 0) {
    paintHero(p, q, here, g.sun, { x: Math.round(X), y: Math.round(Y), sunk, share, t, hold })
  }
  struckOn(p, q, Math.round(X), Math.round(Y) + sunk)
  paintGlass(p, q, x, y, share)
}

/* The light in his glass, or in the eyes of the mask over it. */
function paintGlass(p: Screen, q: Pilot, x: number, y: number, share: number): void {
  if (q.face !== 'back') {
    p.glow(x + 5 + (q.face === 'side' ? (q.left ? -3 : 3) : 0), y + 4, 9, q.suit?.wears('mask') === true ? EYE_LIGHT : GLASS_LIGHT, 0.42 * (1 - 0.6 * q.fog) * (1 - 0.6 * share), 4)
  }
}

interface Little {
  x: number
  y: number
  row: number
  sunk: number
}

/* The small drawing of him with what he wears, his cloak behind him or over his back. */
function paintLittle(p: Screen, q: Pilot, here: Here, rows: readonly string[], at: Little): void {
  const stood = { x: at.x, y: at.y, rows: rows.length - at.sunk, lost: (i: number, j: number) => isLost(here, i, j, at.row) }
  if (q.face === 'front') {
    paintSmallCloak(p, q, stood)
  }
  paintSmall(p, q, here, rows, at)
  if (q.face !== 'front') {
    paintSmallCloak(p, q, stood)
  }
  paintCollar(p, q, stood)
}

/* The small drawing of him, an ink a cell. */
function paintSmall(p: Screen, q: Pilot, here: Here, rows: readonly string[], { x, y, row, sunk }: Little): void {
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
