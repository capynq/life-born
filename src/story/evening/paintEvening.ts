import type { Screen } from '../base/screen'
import { BAYER, mix, type RGB } from '../base/math'
import type { Lifts } from '../land/view/sky/starless'
import { FADES, LAMPLIT } from './evening.constants'

const { steps: STEPS, flat: FLAT } = FADES
/* Between two steps lie so many, that a light fades raggedly. */
const PARTS = 16
const FULL = STEPS * PARTS
const RAGGED = Int32Array.from(BAYER, (k) => Math.floor(k * PARTS))
const LEAST = 0.004
const HALF = 32768
/* Where in `lut` the step of so much light lies, however many lamps shine there. */
const sorts = Int32Array.from({ length: FULL * (FADES.most + 1) }, (_, k) => Math.min(STEPS, k >> 4) * 768)

/* How much of a light is left by the square of how far one is from it: no root for each cell. */
const FALLS = Float32Array.from({ length: FADES.table + 1 }, (_, k) => (1 - Math.sqrt(k / FADES.table)) ** FADES.power)

/* What the hour makes of each value of a colour, once for each step of the light: red, green and blue behind one another. */
const lut = new Uint32Array((STEPS + 1) * 768)
/* The same where no lamp shines: red and green in one look, then blue. */
const dark = { pair: new Uint16Array(65536), blue: new Uint32Array(256) }
/* What each step leaves of red, green and blue, of 65536; three numbers for each. */
const leaves = new Int32Array((STEPS + 1) * 3)
const made = { of: '' }

/* `few`: in so many steps of each colour only; 0: in all of them. */
function renew(tint: RGB, few: number): void {
  const now = `${tint.map((v) => Math.round(v * FADES.tints)).join()}/${few}`
  const step = few === 0 ? 1 : 255 / few
  if (now === made.of) {
    return
  }
  made.of = now
  for (let k = 0; k <= STEPS; k++) {
    for (let c = 0; c < 3; c++) {
      const share = mix(tint[c], Math.max(tint[c], LAMPLIT[c]), k / STEPS)
      leaves[k * 3 + c] = Math.round(Math.min(1, share) * 65536)
      for (let v = 0; v < 256; v++) {
        lut[k * 768 + c * 256 + v] = (0xff000000 | (Math.min(255, Math.round(Math.round((v * share) / step) * step)) << (c * 8))) >>> 0
      }
    }
  }
  const { pair, blue } = dark
  for (let v = 0; v < pair.length; v++) {
    pair[v] = lut[v & 255] | lut[256 + (v >>> 8)]
  }
  for (let v = 0; v < 256; v++) {
    blue[v] = lut[512 + v]
  }
}

/* The light is laid over pairs of cells in pairs of rows: its steps are wider than that, and each cell has its own ragged edge. */
interface Lit {
  readonly x: number
  readonly y: number
  readonly r2: number
  readonly per: number
  /* What it gives by the square of how far one is from it. */
  readonly gives: Int32Array
}

/* One pair of rows: how much of the night each pair of cells is spared, up to `FULL`, and from where to where any light lies, two numbers for each stretch; with it all that is looked up for each cell, for as locals of a loop they are read a third faster. One for the page. */
const row = { by: new Int32Array(0), ends: new Int32Array(0), leaves, sorts, lut, edge: RAGGED }

function litBy({ x, y, r, much }: Lifts): Lit {
  const r2 = (r * r) / 4
  return { x: (x - 0.5) / 2, y, r2, per: FADES.table / r2, gives: Int32Array.from(FALLS, (v) => v * much * FULL) }
}

/* Lays the lights over the pair of rows about y. How many ends of stretches there are. */
function spread(y: number, wide: number, lights: readonly Lit[]): number {
  const { by, ends } = row
  let all = 0
  for (let n = 0; n < lights.length; n++) {
    const { x, y: at, r2, per, gives } = lights[n]
    const deep = (y - at) / FLAT / 2
    const left = r2 - deep * deep
    if (left <= 0) {
      continue
    }
    const half = Math.sqrt(left)
    const x0 = Math.max(0, Math.ceil(x - half))
    const x1 = Math.min(wide, Math.ceil(x + half))
    if (x1 > x0) {
      all = joins(by, ends, all, x0, x1)
      falls(by, gives, x0, x1, x, deep * deep, per)
    }
  }
  return all
}

/* One stretch more among those of the row, which stay in order and apart: it takes in all that it touches, and what of it was dark till now is wiped. */
function joins(by: Int32Array, ends: Int32Array, all: number, x0: number, x1: number): number {
  let at = 0
  while (at < all && ends[at + 1] < x0) {
    at += 2
  }
  let past = at
  let from = x0
  let to = x1
  let clean = x0
  for (; past < all && ends[past] <= to; past += 2) {
    wipe(by, clean, ends[past])
    clean = Math.max(clean, ends[past + 1])
    from = Math.min(from, ends[past])
    to = Math.max(to, ends[past + 1])
  }
  wipe(by, clean, to)
  if (past !== at + 2) {
    ends.copyWithin(at + 2, past, all)
  }
  ends[at] = from
  ends[at + 1] = to
  return all + 2 - (past - at)
}

function wipe(by: Int32Array, from: number, to: number): void {
  for (let i = from; i < to; i++) {
    by[i] = 0
  }
}

function falls(by: Int32Array, gives: Int32Array, x0: number, x1: number, x: number, dy: number, per: number): void {
  for (let i = x0; i < x1; i++) {
    by[i] += gives[((i - x) * (i - x) + dy) * per | 0]
  }
}

/* All that is drawn so far, in the light of the hour, but for what the lamps light. */
export function paintEvening(p: Screen, tint: RGB, lights: readonly Lifts[], few = 0): void {
  if (tint.every((v) => v > 1 - LEAST)) {
    return
  }
  renew(tint, few)
  const { px32, w, h, fine } = p
  const wide = w * fine
  const near = lights.filter((k) => k.much > FADES.least && k.x > -k.r && k.y > -k.r && k.x < w + k.r && k.y < h + k.r).slice(0, FADES.most).map(litBy)
  if (near.length === 0) {
    plain(px32, 0, wide * h * fine)
    return
  }
  if (row.by.length < w || row.ends.length < near.length * 2 + 2) {
    row.by = new Int32Array(w)
    row.ends = new Int32Array(near.length * 2 + 2)
  }
  const { ends } = row
  let all = 0
  let done = 0
  for (let y = 0; y < h * fine; y++) {
    const j = (y / fine) | 0
    if (y % (fine * 2) === 0) {
      all = spread(j + 0.5, (w + 1) >> 1, near)
    }
    for (let n = 0; n < all; n += 2) {
      const [i0, i1] = [ends[n] * 2, Math.min(w, ends[n + 1] * 2)]
      plain(px32, done, y * wide + i0 * fine)
      if (fine === 1 && i1 % 2 === 0) {
        glows(px32, y * wide, ends[n], ends[n + 1], (j & 3) << 2)
      } else if (fine === 2) {
        twofold(px32, y * wide, i0, i1, (j & 3) << 2)
      } else {
        nearly(px32, y * wide, i0, i1, (j & 3) << 2, fine)
      }
      done = y * wide + i1 * fine
    }
  }
  plain(px32, done, wide * h * fine)
}

/* Where no lamp shines: by fours, which costs a fifth less, and it is most of the picture. */
function plain(px32: Uint32Array, from: number, to: number): void {
  const { pair, blue } = dark
  let o = from
  for (const by4 = to - 3; o < by4; o += 4) {
    const a = px32[o]
    const b = px32[o + 1]
    const c = px32[o + 2]
    const d = px32[o + 3]
    px32[o] = pair[a & 65535] | blue[(a >>> 16) & 255]
    px32[o + 1] = pair[b & 65535] | blue[(b >>> 16) & 255]
    px32[o + 2] = pair[c & 65535] | blue[(c >>> 16) & 255]
    px32[o + 3] = pair[d & 65535] | blue[(d >>> 16) & 255]
  }
  for (; o < to; o++) {
    const c = px32[o]
    px32[o] = pair[c & 65535] | blue[(c >>> 16) & 255]
  }
}

/* Two cells of the picture have one light, each its own ragged edge. */
function glows(px32: Uint32Array, from: number, k0: number, k1: number, ragged: number): void {
  const { by, edge, sorts, lut } = row
  let x = from + k0 * 2
  for (let k = k0; k < k1; k++, x += 2) {
    const much = by[k]
    const even = ragged | (k & 1) << 1
    const red = sorts[much + edge[even]]
    const next = sorts[much + edge[even + 1]]
    const a = px32[x]
    const b = px32[x + 1]
    px32[x] = lut[red + (a & 255)] | lut[red + 256 + ((a >>> 8) & 255)] | lut[red + 512 + ((a >>> 16) & 255)]
    px32[x + 1] = lut[next + (b & 255)] | lut[next + 256 + ((b >>> 8) & 255)] | lut[next + 512 + ((b >>> 16) & 255)]
  }
}

/* The same as most often from near, where a cell is two points wide. */
function twofold(px32: Uint32Array, from: number, i0: number, i1: number, ragged: number): void {
  const { by, edge, sorts, lut } = row
  let x = from + i0 * 2
  for (let i = i0; i < i1; i++, x += 2) {
    const red = sorts[by[i >> 1] + edge[ragged | (i & 3)]]
    const a = px32[x]
    const b = px32[x + 1]
    px32[x] = lut[red + (a & 255)] | lut[red + 256 + ((a >>> 8) & 255)] | lut[red + 512 + ((a >>> 16) & 255)]
    px32[x + 1] = lut[red + (b & 255)] | lut[red + 256 + ((b >>> 8) & 255)] | lut[red + 512 + ((b >>> 16) & 255)]
  }
}

/* The same from near, where a cell is many points wide: what is left of each colour is read once for all of them. */
function nearly(px32: Uint32Array, from: number, i0: number, i1: number, ragged: number, fine: number): void {
  const { by, edge, sorts, leaves } = row
  let x = from + i0 * fine
  for (let i = i0; i < i1; i++) {
    const step = sorts[by[i >> 1] + edge[ragged | (i & 3)]] >> 8
    const r = leaves[step]
    const g = leaves[step + 1]
    const b = leaves[step + 2]
    for (const end = x + fine; x < end; x++) {
      const c = px32[x]
      px32[x] = 0xff000000 | ((Math.imul(c & 255, r) + HALF) >>> 16) | (((Math.imul((c >>> 8) & 255, g) + HALF) >>> 8) & 0xff00) | ((Math.imul((c >>> 16) & 255, b) + HALF) & 0xff0000)
    }
  }
}
