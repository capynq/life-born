import { clamp, hash, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { MARK, MOMENT, WHERE } from '../hurt.constants'
import type { Here } from '../../land/here'
import type { Hurts } from '../hurts'
import { BURST, BURST_INKS, PLACES, PLATE, SIGN_INKS, SIGNS, THROWN, WHOLE } from './signs.constants'

/* The cell between his soles, and which side of him his bare arm is on. */
interface At { x: number; y: number; out: number }

/* He on a ground, as far as this has to know him. */
interface Him { hurts: Hurts | null; face: string; left: boolean }

const outOf = ({ face, left }: Him): number => (face === 'back' || (face === 'side' && !left) ? -1 : 1)

/* How many cells he is thrown aside by it. */
export const thrown = ({ hurts, face, left }: Him): number => (hurts === null || hurts.calm ? 0 : Math.round(THROWN * hurts.flinch) * (face === 'side' && !left ? -1 : 1))

/* The same on a ground, whichever way he looks there. */
export function struckOn(p: Screen, him: Him, x: number, y: number): void {
  if (him.hurts !== null) {
    paintMoment(p, him.hurts, { x, y, out: outOf(him) })
  }
}

/* What struck him, over all that stands there and lit by itself, so that it is read at night too. */
export function signOver(p: Screen, q: Him & { col: number; row: number; climb: number }, here: Here): void {
  if (q.hurts !== null) {
    paintSign(p, q.hurts, { x: Math.round(here.x(q.col)), y: Math.round(here.y(q.row, q.col) - q.climb) })
  }
}

/* A star where it struck, and bits of what broke that fall. */
function burst(p: Screen, s: number, { x, y }: { x: number; y: number }, inks: readonly RGB[], calm: boolean): void {
  if (s < BURST.star) {
    const f = s / BURST.star
    for (let k = 0; k < BURST.rays; k++) {
      const a = ((k + 0.5) / BURST.rays) * TAU
      const long = k % 2 === 0 ? 1 : 0.65
      for (let r = BURST.from + f * 5; r < (BURST.from + (BURST.to - BURST.from) * Math.sqrt(f)) * long + 2; r++) {
        block(p, x + Math.cos(a) * r, y + Math.sin(a) * r, inks[k % 2])
      }
    }
  }
  if (s >= MOMENT.flies) {
    return
  }
  const bits = calm ? BURST.bits / 2 : BURST.bits
  for (let k = 0; k < bits; k++) {
    const a = hash(k, 31) * TAU
    const v = BURST.pace * (0.35 + 0.65 * hash(k, 32))
    block(p, x + Math.cos(a) * v * s, y + (Math.sin(a) * v * 0.6 - BURST.up) * s + (BURST.falls * s * s) / 2, inks[k % inks.length])
  }
}

/* Two cells by two. */
function block(p: Screen, x: number, y: number, c: RGB): void {
  const [i, j] = [Math.round(x), Math.round(y)]
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    p.ink(i + a, j + b, c)
  }
}

/* What struck him, on a small plate beside his head, while it is told; always on the same side, however he turns. */
export function paintSign(p: Screen, { cause, since: s }: Hurts, { x, y }: Pick<At, 'x' | 'y'>): void {
  if (s >= MOMENT.told) {
    return
  }
  const rows = SIGNS[cause]
  const { edge } = PLATE
  const [w, h] = [rows[0].length, rows.length]
  const shows = Math.min(clamp(s / PLATE.comes), clamp((MOMENT.told - s) / PLATE.goes))
  const x0 = x - PLATE.beside - (w >> 1)
  const y0 = y - PLATE.over - Math.round(h / 2) + Math.round((1 - clamp(s / PLATE.comes)) * 5)
  for (let j = -edge; j < h + edge; j++) {
    for (let i = -edge; i < w + edge; i++) {
      const [di, dj] = [Math.min(i + edge, w + edge - 1 - i), Math.min(j + edge, h + edge - 1 - j)]
      if (di + dj > 0) {
        const ink = rows[j]?.[i] ?? '.'
        p.ink(x0 + i, y0 + j, ink === '.' ? (di === 0 || dj === 0 || di + dj === 2 ? PLATE.rim : PLATE.ink) : SIGN_INKS[ink], (ink === '.' ? PLATE.a : 1) * shows)
      }
    }
  }
}

/* A band of light goes up him, and small crosses after it. */
function whole(p: Screen, hurts: Hurts, { x, y }: At): void {
  const s = (1 - hurts.well) * MARK.glad
  if (hurts.rises < 1.15) {
    const at = y - Math.round(hurts.rises * WHOLE.high)
    for (let i = -WHOLE.half; i <= WHOLE.half; i++) {
      p.ink(x + i, at, WHOLE.core)
      p.ink(x + i, at + 1, WHOLE.ink, 0.9)
      p.ink(x + i, at + 2, WHOLE.ink, 0.5)
    }
  }
  for (const [side, up, after] of WHOLE.crosses) {
    const f = clamp((s - MOMENT.rises - after) / (MARK.glad - MOMENT.rises - after))
    if (f > 0 && f < 1) {
      cross(p, x + side, y - up - Math.round(f * WHOLE.climbs), clamp((1 - f) * 3))
    }
  }
}

function cross(p: Screen, x: number, y: number, a: number): void {
  for (let j = -3; j <= 3; j++) {
    for (let i = -3; i <= 3; i++) {
      const [m, n] = [Math.min(Math.abs(i), Math.abs(j)), Math.max(Math.abs(i), Math.abs(j))]
      if (m === 0 && n < 3) {
        p.ink(x + i, y + j, WHOLE.cross, a)
      } else if (m + n < 4 && m < 2) {
        p.ink(x + i, y + j, WHOLE.edge, 0.8 * a)
      }
    }
  }
}

/* Over him, on a ground and on a station: the moment something struck him, and the one that makes him whole. All of it goes by how long ago that was. */
export function paintMoment(p: Screen, hurts: Hurts, at: At): void {
  const { since: s, cause, calm, well } = hurts
  if (well > 0) {
    whole(p, hurts, at)
  }
  if (s >= MOMENT.told) {
    return
  }
  const mark = WHERE[cause]
  const { up, side } = PLACES[mark]
  const place = { x: at.x + side * at.out, y: at.y - up }
  p.glow(place.x, place.y, BURST.glow, BURST_INKS[mark][mark === 'glass' ? 1 : 0], BURST.light * (1 - s / MOMENT.told), 6)
  burst(p, s, place, BURST_INKS[mark], calm)
}
