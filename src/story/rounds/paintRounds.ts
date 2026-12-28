import { clamp, mix, TAU, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { rowsAt } from '../hints/keycap'
import { ANSWERS, CROSS, ICONS, LOOKS, ORDER, SIZES, type More, type Round } from './rounds.constants'
import type { Told } from './told'

export interface Laid {
  x: number
  y: number
  /* 1 for large, 0 for small. */
  size: number
  a: number
  /* Seconds since the answer came, for rounds that come one after the other. */
  age?: number
  /* The seconds that go on, for what nobody looked at. */
  t?: number | null
}

const rOf = (size: number): number => mix(SIZES.small.r, SIZES.large.r, size)
const apartOf = (size: number): number => mix(SIZES.small.apart, SIZES.large.apart, size)

/* Half as wide and as high as all of them are together. */
export const halfOf = ({ more }: Pick<Told, 'more'>, size: number): { w: number; h: number } => ({ w: (apartOf(size) * (more === null ? 2 : 3)) / 2 + rOf(size), h: rOf(size) })

function rim(s: Screen, x: number, y: number, r: number, c: RGB, a: number, dots: number): void {
  for (let k = 0; k < dots; k++) {
    const t = (k / dots) * TAU
    s.ink(Math.round(x + Math.cos(t) * r), Math.round(y + Math.sin(t) * r), c, a)
  }
}

/* Only the edge of a picture. */
function outlineOf(rows: readonly string[]): readonly string[] {
  const at = (i: number, j: number): boolean => rows[j]?.[i] === '#'
  return rows.map((row, j) => [...row].map((c, i) => (c === '#' && !(at(i - 1, j) && at(i + 1, j) && at(i, j - 1) && at(i, j + 1)) ? '#' : '.')).join(''))
}
const OUTLINES = new Map(Object.values(ICONS).flatMap(({ large, small }) => [large, small]).map((rows) => [rows, outlineOf(rows)]))

/* What nobody looked at breathes slowly, `t` in seconds; for calm eyes it stands still. */
export const breathOf = (t: number | null): number => (t === null ? 1 : 1 - LOOKS.breath.much * (0.5 - 0.5 * Math.cos((t / LOOKS.breath.s) * TAU)))

/* One round: lit with its picture where the thing is there; pale in a thin ring with a small cross at its foot where it is not; a ring of dots about the outline of the picture where nobody looked. */
export function paintRound(s: Screen, of: Round | More, has: boolean | null, x: number, y: number, r: number, a: number): void {
  if (a < 0.03 || r < 1) {
    return
  }
  const { c, large, small } = ICONS[of]
  const rows = r >= SIZES.from ? large : small
  const half = (rows.length - 1) / 2
  if (has === null) {
    s.disc(x, y, r, LOOKS.back, a * LOOKS.deep * LOOKS.waits)
    rim(s, x, y, r, LOOKS.open, a, LOOKS.dots)
    rowsAt(s, OUTLINES.get(rows) ?? rows, x - half, y - half, LOOKS.open, a * LOOKS.waits)
    return
  }
  const around = Math.ceil(r * TAU * 1.4)
  if (has) {
    s.glow(x, y, r + LOOKS.glow, c, a * LOOKS.shines, 4)
    s.disc(x, y, r, LOOKS.back, a * LOOKS.deep)
    rim(s, x, y, r, c, a, around)
    rowsAt(s, rows, x - half, y - half, c, a)
    return
  }
  s.disc(x, y, r, LOOKS.back, a * LOOKS.deep)
  rim(s, x, y, r, LOOKS.none, a * LOOKS.thin, around)
  rowsAt(s, rows, x - half, y - half, LOOKS.none, a * LOOKS.faint)
  s.disc(x, y + r, 2.5, LOOKS.back, a)
  rowsAt(s, CROSS, x - 1, y + r - 1, LOOKS.cross, a)
}

/* Water, leaf and house beside each other, and after them what else is there. */
export function paintRounds(s: Screen, told: Told, { x, y, size, a, age = Infinity, t = null }: Laid): void {
  const all: readonly (Round | More)[] = told.more === null ? ORDER : [...ORDER, told.more]
  const [r, apart] = [rOf(size), apartOf(size)]
  const from = x - (apart * (all.length - 1)) / 2
  all.forEach((k, n) => {
    const come = clamp((age - n * ANSWERS.next) / ANSWERS.comes)
    const has = k === 'gas' || k === 'iron' ? true : told[k]
    paintRound(s, k, has, Math.round(from + n * apart), Math.round(y), Math.round(r * (0.5 + 0.5 * come)), a * come * (has === null ? breathOf(t) : 1))
  })
}
