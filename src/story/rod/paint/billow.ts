import { BAYER, type RGB } from '../../base/math'
import { givesOf, mixes, signedOf, type Gives } from '../../base/mixes'
import type { Screen } from '../../base/screen'
import { CLOUD } from '../storm/storm.constants'
import { thickAt, vapourOf } from './vapour'

/* Half how high the cloud is over the picture. */
export const DEEP = 40
const WIDE = CLOUD.rx * 2
const HIGH = DEEP * 2
/* It drifts slowly: so many of its rows are made anew in a frame. */
const ROWS = 6
/* So much of its thickness it lacks as it begins to gather: all of it. */
const WISPS = 1.9
/* From how much on there is cloud, by the dither, and from how much on it is of the middle ink and of the pale one. */
const LEAST = Float32Array.from(BAYER, (grain) => 0.24 + grain * 0.16)
const MIDS = Float32Array.from(BAYER, (grain) => 0.15 - (grain - 0.5) * 0.26)
const PALES = Float32Array.from(BAYER, (grain) => 0.95 - (grain - 0.5) * 0.26)
/* All sixteen grains of a cell are of one ink. */
const WHOLE = 0x55555555
const FINE = 1024
/* For an amount from -1 to 3: two bits for each grain that is over its bound, `bits` of them set. */
const over = (bounds: Float32Array, bits: number): Int32Array =>
  Int32Array.from({ length: FINE * 4 }, (_, o) => bounds.reduce((all, bound, k) => (o / FINE - 1 >= bound ? all | (bits << (k * 2)) : all), 0))
const HAS = over(LEAST, 3)
const MID = over(MIDS, 1)
const PALE = over(PALES, 1)

const amount = (v: number): number => Math.max(0, Math.min(FINE * 4 - 1, ((v + 1) * FINE) | 0))

/* The ink of each grain of a cell, two bits for each: 0 is none, 3 the palest. */
function grainsOf(thick: number, light: number): number {
  const o = amount(light)
  return HAS[amount(thick)] & (WHOLE + MID[o] + PALE[o])
}

/* The picture it is laid on: `left` is where it begins; what each ink gives and leaves, the first for where there is none. */
interface Onto {
  px: Int32Array
  wide: number
  fine: number
  left: number
  gives: readonly Gives[]
  rest: Int32Array
  rb: Int32Array
  g: Int32Array
}

/* The body of a cloud, cell by cell. Making it costs more than laying it down, so it is made a few rows at a time. */
export class Billow {
  private readonly grains = new Int32Array(WIDE * HIGH)
  private readonly vapour: Float32Array
  private row = -1

  constructor(seed: number) {
    this.vapour = vapourOf(seed)
  }

  /* `whole`: how much of it has drawn together; before that it is in wisps. */
  drifts(t: number, whole: number): void {
    for (let n = this.row < 0 ? HIGH : ROWS; n > 0; n--) {
      this.row = (this.row + 1) % HIGH
      this.makes(this.row, t, (1 - whole) * WISPS)
    }
  }

  private makes(row: number, t: number, less: number): void {
    const { vapour, grains } = this
    const j = row + 0.5 - DEEP
    for (let col = 0; col < WIDE; col++) {
      const i = col + 0.5 - CLOUD.rx
      const round = 1 - (i / CLOUD.rx) ** 2 - (j / DEEP) ** 2
      if (round >= 0) {
        const much = 0.55 * thickAt(vapour, i + t * 5 + 500, j + 100) + 0.45 * thickAt(vapour, i * 1.7 - t * 4 + 900, j * 1.7 + 130)
        grains[row * WIDE + col] = grainsOf(Math.min(round * 1.5, 0.75) + (much - 0.5) * 2.1 - less, (much - 0.42) * 3.4 - (j / DEEP) * 0.9)
      }
    }
  }

  /* About (x, y), dithered as fine as the picture is; `inks` from the deepest to the palest. */
  lay(p: Screen, x: number, y: number, inks: readonly RGB[], much: number): void {
    const { w, h, fine } = p
    const gives = [givesOf([0, 0, 0], 0), ...inks.map((c) => givesOf(c, Math.round(256 * much)))]
    const on: Onto = {
      px: signedOf(p),
      wide: w * fine,
      fine,
      left: Math.round((x - CLOUD.rx) * fine),
      gives,
      rest: Int32Array.from(gives, (k) => k.rest),
      rb: Int32Array.from(gives, (k) => k.rb),
      g: Int32Array.from(gives, (k) => k.g),
    }
    const top = Math.round((y - DEEP) * fine)
    for (let row = Math.max(0, Math.floor(-top / fine)); row < Math.min(HIGH, (h * fine - top) / fine); row++) {
      this.lays(on, row * WIDE, Math.max(0, top + row * fine), Math.min(h * fine, top + (row + 1) * fine))
    }
  }

  /* The row of its cells from `first` on, from the picture's row `j0` to before `j1`: cells of one ink at once, the others grain by grain. */
  private lays(on: Onto, first: number, j0: number, j1: number): void {
    const { grains } = this
    const { px, wide, fine, left, gives } = on
    for (let from = first, o = from; from < first + WIDE; from = o) {
      const all = grains[from]
      const ink = all & 3
      const whole = all === (WHOLE * ink | 0)
      do {
        o++
      } while (whole && o < first + WIDE && grains[o] === all)
      const i0 = Math.max(0, left + (from - first) * fine)
      const i1 = Math.min(wide, left + (o - first) * fine)
      for (let j = j0; j < j1 && all !== 0; j++) {
        if (whole) {
          mixes(px, j * wide + i0, j * wide + i1, gives[ink])
        } else {
          speckles(on, all >>> ((j & 3) << 3), j * wide + i0, i0, i1)
        }
      }
    }
  }
}

/* A cell's points of one row from `i0` on, by the four grains of that row. It has no branch: no page foresees a dither. */
function speckles({ px, rest, rb, g }: Onto, four: number, at: number, i0: number, i1: number): void {
  for (let i = i0, o = at; i < i1; i++, o++) {
    const k = (four >>> ((i & 3) << 1)) & 3
    const c = px[o]
    const keeps = rest[k]
    px[o] = -16777216 | (((Math.imul(c & 0xff00ff, keeps) + rb[k]) >>> 8) & 0xff00ff) | (((Math.imul(c & 0xff00, keeps) + g[k]) >>> 8) & 0xff00)
  }
}
