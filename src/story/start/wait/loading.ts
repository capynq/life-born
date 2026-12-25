import { BAYER, blended, clamp, mix, packed, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { between } from '../../base/tint'
import { Letters, paintCells } from '../../scan/letters'
import { BAR, COUNTS, FIGURES, INKS, LAID, MILLION, TRACK, WORDS, YEARS } from './loading.constants'

const LINES = [WORDS.million, WORDS.billion]
/* The cells it may touch: so many above the figures and to the sides of the bar, and so many rows. */
const BAND = { up: 6, side: 18, high: 46 } as const

const RIM = packed(...INKS.rim)
const BED = packed(...INKS.bed)

/* How long the universe takes to so many years, with the time to the first look for a star as one. */
export const timeTo = (year: number, first: number = YEARS.first): number => Math.log(1 + Math.max(0, year) / YEARS.bends) / Math.log(1 + first / YEARS.bends)

/* How full the bar is at a year: evenly in time as long as no star can be there yet or most are not, then slower and slower toward the end it does not reach by itself. */
export function shareAt(year: number, first?: number): number {
  const { pace, even } = BAR
  const t = timeTo(year, first)
  if (t <= even) {
    return t * pace
  }
  const left = 1 - even * pace
  return 1 - left / (1 + ((t - even) * pace) / left)
}

/* The age in figures and their word. */
export function ageOf(year: number): { figures: string; word: string } {
  const millions = Math.floor(year / MILLION)
  return millions < 1000 ? { figures: String(Math.max(0, millions)), word: WORDS.million } : { figures: (Math.floor(millions / 10) / 100).toFixed(2), word: WORDS.billion }
}

/* What one waits for: how old the universe is by now, and how far it has come on its way to a first star with worlds. */
export class Loading {
  share = 0
  private year = 0
  private began = -1
  private at = 0
  private under = new Uint32Array(0)
  private readonly letters = new Letters()
  /* The bar when it is full, row by row. */
  private full = new Uint32Array(0)

  /* `first`: the year of the first look for a star, when it is not the usual one. */
  constructor(private readonly first?: number) {}

  /* The words are cut before they are needed. */
  bake(): void {
    LINES.find((line) => this.letters.wide(line) === 0)
  }

  /* `year` is the universe's own; a run that begins later has its bar from there. */
  step(dt: number, year: number, found: boolean): void {
    this.at += dt
    if (this.began < 0) {
      this.began = shareAt(year, this.first)
      this.year = year
    }
    this.year += Math.max(0, year - this.year) * (1 - Math.exp(-dt * COUNTS))
    const to = found ? 1 : (shareAt(this.year, this.first) - this.began) / (1 - this.began)
    this.share = Math.max(this.share, mix(this.share, to, 1 - Math.exp(-dt * BAR.eager * (found ? 2 : 1))))
  }

  /* `show` 0 to 1: it comes and goes cell by cell. */
  paint(s: Screen, show: number): void {
    if (show <= 0) {
      return
    }
    if (show >= 1) {
      this.all(s)
      return
    }
    const wide = Math.min(s.w, trackWide(s) + BAND.side * 2)
    const x0 = Math.floor((s.w - wide) / 2)
    const y0 = LAID.y - BAND.up
    if (this.under.length !== wide * BAND.high) {
      this.under = new Uint32Array(wide * BAND.high)
    }
    const { under } = this
    for (let j = 0; j < BAND.high; j++) {
      const o = (y0 + j) * s.w + x0
      under.set(s.px32.subarray(o, o + wide), j * wide)
    }
    this.all(s)
    for (let k = 0; k < under.length; k++) {
      const i = x0 + (k % wide)
      const j = y0 + Math.floor(k / wide)
      if (BAYER[(j & 3) * 4 + (i & 3)] >= show) {
        s.px32[j * s.w + i] = under[k]
      }
    }
  }

  private all(s: Screen): void {
    const { letters } = this
    const { figures, word } = ageOf(this.year)
    const drawn = [...figures].map((c) => FIGURES[c])
    const long = drawn.reduce((n, rows) => n + rows[0].length + LAID.digit, 0)
    let x = Math.round((s.w - long - LAID.word - letters.wide(word)) / 2)
    for (const rows of drawn) {
      paintCells(s, x, LAID.y, { w: rows[0].length, h: rows.length, lit: (i, j) => rows[j]?.[i] === '#' }, INKS.letter)
      x += rows[0].length + LAID.digit
    }
    letters.paint(s, word, x + LAID.word, LAID.y, INKS.letter)
    this.track(s)
  }

  /* From a small burst to a small world by its sun. */
  private track(s: Screen): void {
    const wide = trackWide(s)
    const x = Math.round((s.w - wide) / 2)
    const y = LAID.y + 11 + LAID.gap
    const { high } = TRACK
    if (this.full.length !== wide * high) {
      this.full = Uint32Array.from({ length: wide * high }, (_, k) => packed(...fire(k % wide, Math.floor(k / wide), wide, high)))
    }
    const full = this.share * wide
    const whole = Math.min(wide, Math.floor(full))
    for (let j = -1; j <= high; j++) {
      const row = (y + j) * s.w + x
      if (j < 0 || j === high) {
        s.px32.fill(RIM, row, row + wide)
        continue
      }
      s.px32.fill(BED, row, row + wide)
      s.px32[row - 1] = RIM
      s.px32[row + wide] = RIM
      s.px32.set(this.full.subarray(j * wide, j * wide + whole), row)
      if (whole < wide) {
        s.px32[row + whole] = blended(BED, this.full[j * wide + whole], Math.floor((full - whole) * 256))
      }
    }
    if (full > 1) {
      s.glow(x + full, y + high / 2 - 0.5, 9, INKS.gold, 0.45 + 0.12 * Math.sin(this.at * 2.4), 5)
    }
    const middle = y + (high - 1) / 2
    burst(s, x - TRACK.sign, middle)
    world(s, x + wide + TRACK.sign, middle, this.share)
  }
}

const trackWide = (s: Screen): number => Math.round(Math.min(TRACK.wide, s.w * TRACK.share))

function fire(i: number, j: number, wide: number, high: number): RGB {
  return j === 0 ? INKS.top : between(INKS.hot, INKS.gold, i / wide, j === high - 1 ? 0.72 : 1)
}

function burst(s: Screen, x: number, y: number): void {
  for (let k = 1; k <= 4; k++) {
    const ink = k > 2 ? INKS.hot : INKS.gold
    const b = 1 - k * 0.14
    for (const [i, j] of [[k, 0], [-k, 0], [0, k], [0, -k]]) {
      s.ink(x + i, y + j, ink, b)
    }
    if (k < 3) {
      for (const [i, j] of [[k, k], [-k, k], [k, -k], [-k, -k]]) {
        s.ink(x + i, y + j, INKS.hot, b)
      }
    }
  }
  s.ink(x, y, INKS.top)
}

/* It lies in the dark until its light is near. */
function world(s: Screen, x: number, y: number, share: number): void {
  const r = 4
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      if (i * i + j * j > r * r + 2) {
        continue
      }
      const ground = Math.sin(i * 1.7 + j * 0.6 + 1) + Math.sin(j * 1.9 - i * 0.4) > 0.35 ? INKS.land : INKS.sea
      const day = clamp((-i - j * 0.6) * 0.16 + 0.1 + share * 0.9)
      s.ink(x + i, y + j, between(INKS.night, ground, day))
    }
  }
}
