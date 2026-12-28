import { bayer, hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { NearScreen } from '../../land/near/nearScreen'
import type { Cell } from '../../land/here'
import { paintLyingGlove } from '../../glove/paintLyingGlove'
import { paintLyingLine } from '../../land/line/find/paintLyingLine'
import { paintLyingRod } from '../../rod/paint/paintRod'
import { paintHoops } from '../../yonder/paint/paintHoops'
import { isPiece, type Piece } from '../../grow/grown'
import { paintPiece } from '../../grow/paintPiece'
import { paintLyingSuit } from '../../suit/look/lying'
import { isGarb, type Garb } from '../../suit/suit.constants'
import { BALL_GLOW, BALLS, CORK, LEVEL, LINE, SHAPE_INKS, SHAPES } from './inks.constants'
import { nearBall, nearGlint, nearIron } from './nearLoad'
import { paintWare, type Ware } from './wares'

/* What a pilot can take: most of it is carried in two hands, one at a time; the hoops go on his boots at once. */
export type Ball = 'water' | 'green'
export type Load = 'iron' | Ball | Piece | Ware | 'hoops' | 'glove' | 'line' | 'rod' | Garb

/* A ball of glass, which bursts where it is thrown. */
export const isBall = (kind: Load): kind is Ball => kind === 'water' || kind === 'green'

/* What she brought along lay on no ground here. */
export const NO_ID = -1
/* What those who live here have set down for him. */
export const GIVEN = -2

export interface Item {
  kind: Load
  /* Which plate or lump it is. */
  shape: number
  /* Its number on the ground it was found on, or NO_ID. */
  id: number
  /* Handed to one of those who live here: he may ask for it again. */
  given?: boolean
}

/* A thing in the air: how high it is and how it goes. */
export interface Tossed {
  z: number
  vc: number
  vr: number
  vz: number
  /* The sea or the cleft gives it back: where it comes down it stays. */
  back?: true
}

export interface Thing extends Item, Cell {
  air: Tossed | null
  /* Just handed out of the hatch: she does not take it back. */
  out?: boolean
  /* He let go of it here himself: whoever wants it may take it. */
  laid?: boolean
  /* Given back to him: it is set down whole, and none of them wants it again. */
  whole?: boolean
  /* A ball that is out of its glass since it was thrown: it bursts where it comes down. */
  bursts?: boolean
}

const WIDE = 15
const GLINT: RGB = [255, 240, 210]

function paintIron(p: Screen, X: number, Y: number, shape: number): void {
  if (p instanceof NearScreen && p.fine > 1) {
    nearIron(p, X, Y, shape)
    return
  }
  const rows = SHAPES[shape % SHAPES.length]
  const flip = shape % 2 === 1
  const at = (i: number, j: number): string => rows[j]?.[flip ? WIDE - 1 - i : i] ?? '.'
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= WIDE; i++) {
      const c = at(i, j)
      if (c !== '.') {
        p.ink(X - 7 + i, Y - 6 + j, SHAPE_INKS[c])
      } else if (at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
        p.ink(X - 7 + i, Y - 6 + j, LINE, 0.7)
      }
    }
  }
}

/* A glint runs over it, slow, so that iron is found by its light. */
function glint(p: Screen, X: number, Y: number, t: number, shape: number, shine: number): void {
  const g = (t * 0.32 + shape * 0.37) % 1
  if (shine <= 0 || g >= 0.16) {
    return
  }
  const a = Math.sin((g / 0.16) * Math.PI) * shine
  if (p instanceof NearScreen && p.fine > 1) {
    nearGlint(p, X + (g / 0.16) * 12 - 6, Y - 4, GLINT, a)
    return
  }
  const q = Math.round((g / 0.16) * 12) - 6
  for (let k = -3; k <= 3; k++) {
    const b = a * (1 - Math.abs(k) / 4)
    p.add(X + q + k, Y - 4, ...GLINT, b)
    p.add(X + q, Y - 4 + k, ...GLINT, b)
  }
}

/* A glass ball of water, so `full`; with life in it, it shines. */
function paintBall(p: Screen, kind: Ball, X: number, Y: number, t: number, full: number): void {
  const inks = BALLS[kind]
  const { r, c, a } = BALL_GLOW[kind]
  p.glow(X, Y, r, c, a * full, 5)
  if (p instanceof NearScreen && p.fine > 1) {
    nearBall(p, kind, X, Y, t, full)
    return
  }
  const low = LEVEL.empty + (LEVEL.full - LEVEL.empty) * full
  if (full < 1) {
    rim(p, X, Y)
  }
  for (let j = -5; j <= 5; j++) {
    for (let i = -5; i <= 5; i++) {
      const d = i * i + j * j
      const wave = low + Math.sin(t * 2.2 + i * 0.7) * 0.7
      if (d > 27) {
        continue
      }
      if (d > 19) {
        p.ink(X + i, Y + j, [214, 232, 240], i + j < 0 ? 0.95 : 0.5)
      } else if (j < wave) {
        p.ink(X + i, Y + j, [210, 235, 245], 0.25)
      } else {
        const k = (j - wave) / 6 + bayer(i + 8, j + 8) * 0.3
        const lives = kind === 'green' && hash(i * 7 + j * 31 + Math.floor(t * 0.7 + i * 0.3), 6) < 0.2
        p.ink(X + i, Y + j, inks[lives ? 3 : k > 0.75 ? 0 : k > 0.35 ? 1 : 2])
      }
    }
  }
  p.ink(X - 2, Y - 3, [255, 255, 255])
  p.ink(X - 3, Y - 2, [255, 255, 255], 0.8)
  for (let i = -2; i <= 2; i++) {
    p.ink(X + i, Y - 6, CORK)
  }
}

/* A dark line round clear glass, so that it is seen on snow. */
function rim(p: Screen, X: number, Y: number): void {
  for (let j = -6; j <= 6; j++) {
    for (let i = -6; i <= 6; i++) {
      const d = i * i + j * j
      if (d > 27 && d <= 40) {
        p.ink(X + i, Y + j, LINE, 0.7)
      }
    }
  }
}

/* `shine` 0 to 1 is how clearly it asks to be looked at. */
export function paintLoad(p: Screen, { kind, shape, full = 1 }: Pick<Item, 'kind' | 'shape'> & { full?: number }, x: number, y: number, t: number, shine = 0): void {
  const X = Math.round(x)
  const Y = Math.round(y)
  if (kind === 'iron') {
    paintIron(p, X, Y, shape)
    glint(p, X, Y, t, shape, shine)
  } else if (kind === 'hoops') {
    paintHoops(p, X, Y, t, shine)
  } else if (kind === 'glove') {
    paintLyingGlove(p, X, Y, t, shine)
  } else if (kind === 'line') {
    paintLyingLine(p, X, Y, t, shine)
  } else if (kind === 'rod') {
    paintLyingRod(p, X, Y, t, shine)
  } else if (isGarb(kind)) {
    paintLyingSuit(p, kind, shape, X, Y, t, shine)
  } else if (isBall(kind)) {
    paintBall(p, kind, X, Y, t, full)
  } else if (isPiece(kind)) {
    paintPiece(p, kind, X, Y - 1, t)
    glint(p, X, Y, t, shape, shine)
  } else {
    paintWare(p, kind, X, Y)
  }
}
