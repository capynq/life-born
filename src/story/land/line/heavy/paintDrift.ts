import { clamp, hash, packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { between } from '../../../base/tint'
import { FORE, WET } from '../../ground/ground.constants'
import type { Here } from '../../here'
import { NearScreen, type Sheet } from '../../near/nearScreen'
import type { Drift } from './drift'

const BARK: readonly RGB[] = [[58, 36, 34], [92, 58, 44], [130, 86, 58], [168, 118, 78]]
const RINGS: readonly RGB[] = [[196, 150, 100], [150, 104, 66]]
const ROCK: readonly RGB[] = [[52, 46, 62], [84, 76, 92], [122, 112, 124], [166, 156, 158]]
const RIM: RGB = [24, 16, 28]
const SHADE: RGB = [18, 14, 26]
/* Burned wood, and in how many steps it turns black. */
const CHAR: RGB = [26, 21, 28]
const CHARS = { steps: 8, most: 0.86 } as const
const LOG = { half: 13, r: 4.4, sunk: 2.2 } as const

/* How dark its shadow is. */
const DIM = 0.33

/* How it looks about its foot: `wide` cells to each side. */
interface Form {
  wide: number
  ink: (x: number, y: number) => RGB | null
  shaded: (x: number, y: number) => boolean
}

/* It as it lies, drawn anew only when it moves or is seen from nearer. */
interface Lying {
  key: string
  wide: number
  sheet: Sheet
}

const lying = new WeakMap<Drift, Lying>()

const step = (inks: readonly RGB[], k: number): RGB => inks[Math.max(0, Math.min(inks.length - 1, Math.floor(k * inks.length)))]

/* A trunk or a boulder as it lies, rolled as far as it was drawn. */
export function paintDrift(p: Screen, k: Drift, here: Here): void {
  const X = here.x(k.col)
  const Y = here.y(k.row, k.col)
  if (X < -30 || Y < -30 || X > p.w + 30 || Y > p.h + 30) {
    return
  }
  const wet = here.wet(k.col, k.row) > WET.land
  if (p instanceof NearScreen) {
    const { wide, sheet } = lyingOf(k, wet, p.fine)
    p.carry(X, Y, () => p.blit(Math.round(X), Math.round(Y), -wide * p.fine, -wide * p.fine, sheet))
    return
  }
  const { wide, ink, shaded } = formOf(k, wet)
  p.spread(X - wide, Y - wide, X + wide, Y + wide, DIM, (x, y) => (shaded(x - X, y - Y) ? SHADE : null))
  p.spread(X - wide, Y - wide, X + wide, Y + wide, 1, (x, y) => ink(x - X, y - Y))
}

const formOf = (k: Drift, wet: boolean): Form => (k.is === 'log' ? trunk(k, wet) : boulder(k, wet))

function lyingOf(k: Drift, wet: boolean, fine: number): Lying {
  const key = `${k.turn} ${k.roll} ${wet} ${fine} ${Math.round(k.char * CHARS.steps)}`
  const had = lying.get(k)
  if (had?.key === key) {
    return had
  }
  const { wide, ink, shaded } = formOf(k, wet)
  const w = (wide * 2 + 1) * fine
  const cells = new Uint32Array(w * w)
  const dim = ((packed(...SHADE) & 0xffffff) | (Math.round(DIM * 255) << 24)) >>> 0
  for (let o = 0; o < cells.length; o++) {
    const x = ((o % w) + 0.5) / fine - wide - 0.5
    const y = (Math.floor(o / w) + 0.5) / fine - wide - 0.5
    const c = ink(x, y)
    cells[o] = c !== null ? packed(...c) : shaded(x, y) ? dim : 0
  }
  const now = { key, wide, sheet: { w, h: w, cells } }
  lying.set(k, now)
  return now
}

function trunk({ turn, seed, roll, char }: Drift, wet: boolean): Form {
  const burned = (Math.round(char * CHARS.steps) / CHARS.steps) * CHARS.most
  const skin = (c: RGB): RGB => between(c, CHAR, burned)
  const [c, s] = [Math.cos(turn), Math.sin(turn) * FORE]
  const d = Math.hypot(c, s)
  const [ux, uy] = [c / d, s / d]
  const half = LOG.half * d
  const { r } = LOG
  const up = r - (wet ? LOG.sunk : 0)
  const ink = (dx: number, y: number): RGB | null => {
    const dy = y + up
    const along = dx * ux + dy * uy
    /* The water hides the lower part of it all along. */
    if (wet && dy - Math.max(-half, Math.min(half, along)) * uy > up + 1) {
      return null
    }
    const over = dx * -uy + dy * ux
    const near = uy >= 0 ? along - half : -along - half
    const flat = 0.35 + 0.65 * Math.abs(uy)
    /* The sawn end that looks at us. */
    const end = Math.hypot(near / flat, over)
    if (end < r) {
      return skin(end > r - 1 ? BARK[1] : RINGS[Math.floor(end * 0.9) % 2])
    }
    /* Past its ends it is round. */
    const round = near > 0 ? end : near < -2 * half ? Math.hypot((near + 2 * half) / flat, over) : Math.abs(over)
    if (round > r) {
      return round < r + 1 ? RIM : null
    }
    const lit = 0.5 - (ux >= 0 ? over : -over) / (2 * r)
    const bark = hash(Math.floor(along * 0.45 + seed), Math.floor(over * 0.9 + roll * 2)) - 0.5
    return skin(step(BARK, clamp(lit * 0.8 + 0.12 + bark * 0.34)))
  }
  return { wide: Math.ceil(LOG.half + r * 2) + 3, ink, shaded: (x, y) => !wet && inRod(x, y - 1.5, ux, uy, half, r) < 1 }
}

const inRod = (dx: number, dy: number, ux: number, uy: number, half: number, r: number): number => {
  const along = Math.max(-half, Math.min(half, dx * ux + dy * uy))
  return Math.hypot(dx - along * ux, dy - along * uy) / r
}

function boulder({ r, seed, roll, turn }: Drift, wet: boolean): Form {
  const up = r * 0.72 - (wet ? 2 : 0)
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const wide = (a: number): number => r * (1 + 0.1 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 5 + seed * 2 + roll))
  const ink = (dx: number, y: number): RGB | null => {
    if (wet && y > 0) {
      return null
    }
    const dy = (y + up) / 0.86
    const d = Math.hypot(dx, dy)
    const w = wide(Math.atan2(dy, dx))
    if (d > w) {
      return d < w + 1.1 ? RIM : null
    }
    /* What is on its skin goes over it as it rolls. */
    const z = Math.sqrt(Math.max(0, w * w - d * d)) / r
    const spot = hash(Math.floor((dx * c + dy * s) * 0.38 - roll * r * 0.38 + 90), Math.floor((dx * -s + dy * c) * 0.38 + seed))
    const lit = 0.3 + 0.36 * z - (dx * 0.4 + dy) / (w * 2.9)
    return step(ROCK, clamp(lit + (spot - 0.5) * 0.24))
  }
  return { wide: Math.ceil(r * 2) + 3, ink, shaded: (x, y) => !wet && ((x - 1.5) / (r + 1)) ** 2 + (y / (r * 0.5)) ** 2 < 1 }
}
