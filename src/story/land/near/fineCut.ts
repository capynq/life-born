import { clamp, hash, mix, packed, type RGB } from '../../base/math'
import { rimmed } from './fineHull'
import type { NearScreen, Sheet } from './nearScreen'

/* A small thing drawn in letters, a letter a cell: what is what in it, how grainy it is and how ragged its inks meet, 0 to 1. A cell of the letter `knob` is a rivet on what lies about it. */
export interface Cut {
  rows: readonly string[]
  inks: Readonly<Record<string, RGB>>
  flip?: boolean
  grain: number
  ragged: number
  knob?: string
}

const NONE = '.'
/* How far a cell pulls at the points about it; how wide the lit and the dark rim are, how strong, and the line round it all, in cells. */
const PULL = 0.5
const BEVEL = { wide: 0.36, light: 0.34, dark: 0.3 } as const
const LINE = 0.34
const KNOB = { r: 0.46, light: 0.5, dark: 0.62 } as const

const made = new Map<string, Sheet>()
/* What has been seen from near. */
const known = new Map<string, Cut>()
const pulls = new Map<number, Float32Array>()

/* For each point of a cell, how much each of the nine cells about it counts. */
function pullsOf(fine: number): Float32Array {
  const had = pulls.get(fine)
  if (had !== undefined) {
    return had
  }
  const all = Float32Array.from({ length: fine * fine * 9 }, (_, n) => {
    const k = n % 9
    const o = Math.floor(n / 9)
    const x = ((o % fine) + 0.5) / fine - 0.5 - ((k % 3) - 1)
    const y = (Math.floor(o / fine) + 0.5) / fine - 0.5 - (Math.floor(k / 3) - 1)
    return Math.exp((-x * x - y * y) / (2 * PULL * PULL))
  })
  pulls.set(fine, all)
  return all
}

/* For each point the letter that pulls most, as its place in `letters`; 0 is nothing. */
function lettersOf({ rows, flip = false, knob }: Cut, letters: string[], fine: number): { w: number; h: number; at: Uint8Array } {
  const [cols, lines] = [rows[0].length, rows.length]
  const w = (cols + 2) * fine
  const h = (lines + 2) * fine
  const at = new Uint8Array(w * h)
  const pull = pullsOf(fine)
  const of = (i: number, j: number): number => Math.max(0, letters.indexOf(rows[j]?.[flip ? cols - 1 - i : i] ?? NONE))
  const plain = (i: number, j: number): number => {
    const k = of(i, j)
    return letters[k] === knob ? Math.max(of(i - 1, j), of(i + 1, j), of(i, j - 1)) : k
  }
  const sums = new Float32Array(letters.length)
  for (let j = 0; j < lines + 2; j++) {
    for (let i = 0; i < cols + 2; i++) {
      const about = Array.from({ length: 9 }, (_, k) => plain(i - 1 + (k % 3) - 1, j - 1 + Math.floor(k / 3) - 1))
      const first = about[0]
      const same = about.every((k) => k === first)
      if (same && first === 0) {
        continue
      }
      const from = j * fine * w + i * fine
      for (let o = 0; o < fine * fine; o++) {
        at[from + Math.floor(o / fine) * w + (o % fine)] = same ? first : strongest(about, pull, o * 9, sums)
      }
    }
  }
  return { w, h, at }
}

/* Nothing wins only over all inks together. */
function strongest(about: readonly number[], pull: Float32Array, from: number, sums: Float32Array): number {
  sums.fill(0)
  for (let n = 0; n < 9; n++) {
    sums[about[n]] += pull[from + n]
  }
  let all = 0
  let best = 1
  for (let k = 1; k < sums.length; k++) {
    all += sums[k]
    best = sums[k] > sums[best] ? k : best
  }
  return all > sums[0] ? best : 0
}

function carved(cut: Cut, fine: number): Sheet {
  const letters = [NONE, ...Object.keys(cut.inks)]
  const { w, h, at } = lettersOf(cut, letters, fine)
  const cells = new Uint32Array(w * h)
  const edge = Math.max(1, Math.round(BEVEL.wide * fine))
  const stray = Math.round(cut.ragged * fine * 0.6)
  const has = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < w && j < h && at[j * w + i] !== 0
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const o = j * w + i
      if (at[o] === 0) {
        continue
      }
      const [a, b] = [Math.round((hash(o, 3) - 0.5) * 2 * stray), Math.round((hash(o, 5) - 0.5) * 2 * stray)]
      const ink = cut.inks[letters[has(i + a, j + b) ? at[o + b * w + a] : at[o]]]
      const long = hash(Math.floor((i + j * 0.4) / fine) + j * 131, 9)
      const v = (long * 0.6 + hash(o, 7) * 0.4 - 0.5) * cut.grain
      cells[o] = lit(ink, v + (has(i - edge, j - edge) ? 0 : BEVEL.light) - (has(i + edge, j + edge) ? 0 : BEVEL.dark))
    }
  }
  const sheet = { w, h, cells }
  if (cut.knob !== undefined) {
    rivets(sheet, cut, fine)
  }
  rimmed(sheet, Math.max(1, Math.round(LINE * fine)))
  return sheet
}

/* An ink nearer to white by `v`, or below 0 to black. */
function lit(c: RGB, v: number): number {
  const to = v > 0 ? 255 : 0
  const s = clamp(Math.abs(v))
  return packed(Math.round(mix(c[0], to, s)), Math.round(mix(c[1], to, s)), Math.round(mix(c[2], to, s)))
}

/* Round heads, lit from the upper left, each in its own small dark. */
function rivets({ w, cells }: Sheet, { rows, flip = false, knob = NONE, inks }: Cut, fine: number): void {
  const cols = rows[0].length
  const r = KNOB.r * fine
  rows.forEach((line, j) => {
    for (let i = 0; i < cols; i++) {
      if (line[flip ? cols - 1 - i : i] !== knob) {
        continue
      }
      const [cx, cy] = [(i + 1.5) * fine - 0.5, (j + 1.5) * fine - 0.5]
      for (let y = Math.ceil(cy - r * 1.5); y <= cy + r * 1.5; y++) {
        for (let x = Math.ceil(cx - r * 1.5); x <= cx + r * 1.5; x++) {
          const o = y * w + x
          const d = Math.hypot(x - cx, y - cy)
          if (cells[o] === 0 || Math.hypot(x - cx - r * 0.3, y - cy - r * 0.3) > r * 1.15) {
            continue
          }
          cells[o] = d > r ? lit(inks[knob], -KNOB.dark * 0.6) : lit(inks[knob], (KNOB.light * (cx - x + cy - y)) / r + 0.24)
        }
      }
    }
  })
}

function sheetOf(name: string, cut: Cut, fine: number): Sheet {
  const key = `${name} ${fine}`
  const had = made.get(key)
  if (had !== undefined) {
    return had
  }
  const sheet = carved(cut, fine)
  made.set(key, sheet)
  return sheet
}

/* Carves one more of the things that were seen, for a fineness that is still to come; false when all are there. */
export function carveAhead(fine: number): boolean {
  for (const [name, cut] of known) {
    if (!made.has(`${name} ${fine}`)) {
      sheetOf(name, cut, fine)
      return true
    }
  }
  return false
}

/* Paints it from near, the corner of its letters at the cell (x, y). It is carved once for each fineness. */
export function paintCut(p: NearScreen, name: string, cut: Cut, x: number, y: number): void {
  known.set(name, cut)
  p.blit(x - 1, y - 1, 0, 0, sheetOf(name, cut, p.fine))
}
