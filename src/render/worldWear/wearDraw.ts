import { hash32 } from '../../sim/rng'
import type { PlanetSpec } from '../../systems'
import type { WorldWear } from '../../systems/rareWorlds'
import type { Light } from '../closeFrame'
import { BAYER4 } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { shownWall, starTime } from '../starTime'
import type { TagDisc } from '../systemTag'
import { CORE_BALL, CURL, PEBBLE, PEBBLE_INKS, PUFF_BALL, SHEET_FIRST_PX, SMALL_TAIL, TAIL, TAIL_SHEET, TAIL_TAG, type TailKind } from './wear.constants'
import { ballShare } from './wornSize'
import { ballSheet, curlSheet, GAS_LEAST, HOT, tailSheet, type BallSheet, type TailSheet } from './wearSheets'

/* The tails, the swollen air and the bare core of the worlds that wear them: the map, the close-up and the small pictures draw them from here alike. */

type Wear = Readonly<WorldWear>
type World = Pick<PlanetSpec, 'm0'>

const UNIT = 1 / 4294967296
const CLEAR = 255
const BAYER = Uint8Array.from(BAYER4, (b) => b * 255)
/* Places in a sheet are whole numbers, so many to a point. */
const FINE = 65536
const FINE_BITS = 16
/* Where between two points of a sheet each place of the grid reads, along and across: a sheet drawn larger than it is melts from point to point. */
const BETWEEN_U = Int32Array.from(BAYER4, (_, k) => (BAYER4[(k + 5) & 15] - 0.47) * FINE)
const BETWEEN_V = Int32Array.from(BAYER4, (_, k) => (BAYER4[((k & 3) * 4 + (k >> 2)) ^ 6] - 0.47) * FINE)

const smooth = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* An ink for each amount and each of the grid's sixteen places; `solid` never lets through what lies behind. */
function inkTable(amounts: number, inks: readonly number[], solid: boolean): Uint8Array {
  const table = new Uint8Array(amounts * 16)
  for (let v = 0; v < amounts; v++) {
    for (let b = 0; b < 16; b++) {
      const steps = solid ? inks.length - 1 : inks.length
      const at = Math.floor((v / (amounts - 1)) * steps + BAYER4[b]) - (solid ? 0 : 1)
      table[v * 16 + b] = at < 0 ? CLEAR : inks[Math.min(inks.length - 1, at)]
    }
  }
  return table
}

const tailInks = new Map<TailKind, Uint8Array>()
const tailInk = (kind: TailKind): Uint8Array => {
  let table = tailInks.get(kind)
  if (table === undefined) {
    table = inkTable(256, TAIL[kind].inks, false)
    tailInks.set(kind, table)
  }
  return table
}
const puffInks = inkTable(HOT, PUFF_BALL.inks, true)
const coreInks = new Uint8Array([...inkTable(HOT, CORE_BALL.inks, true), ...inkTable(56, CORE_BALL.hot, true)])

const flow = (): number => {
  const wall = shownWall()
  return Number.isNaN(wall) ? 0 : starTime(wall)
}

let thicks = new Uint8Array(0)

/* What the curls leave of a tail's gas, for the points of its sheet the view (its corners at `u0`, `v0` and on by a step a pixel) can show: laid out as the sheet is. */
function thickSheet({ w, data, top, foot, start, end }: TailSheet, u0: number, v0: number, stepU: number, stepV: number, width: number, height: number, drift: number, kept: number, more: number): Uint8Array {
  if (thicks.length < data.length) {
    thicks = new Uint8Array(data.length)
  }
  const curls = curlSheet()
  const [uAcross, uDown] = [stepU * width, (-stepV * height * TAIL_SHEET.along) / TAIL_SHEET.across]
  const [vAcross, vDown] = [stepV * width, (stepU * height * TAIL_SHEET.across) / TAIL_SHEET.along]
  const fromU = Math.max(start, Math.floor(u0 + Math.min(0, uAcross) + Math.min(0, uDown)) - 1)
  const toU = Math.min(end - 1, Math.ceil(u0 + Math.max(0, uAcross) + Math.max(0, uDown)) + 1)
  const fromV = Math.max(top, Math.floor(v0 + Math.min(0, vAcross) + Math.min(0, vDown)) - 1)
  const toV = Math.min(foot - 1, Math.ceil(v0 + Math.max(0, vAcross) + Math.max(0, vDown)) + 1)
  for (let line = fromV; line <= toV; line++) {
    const curlRow = (line & (CURL.h - 1)) << 8
    for (let col = fromU; col <= toU; col++) {
      const gas = data[line * w + col]
      const thick = gas > GAS_LEAST ? (gas * (kept + ((more * curls[curlRow | ((col + drift) & (CURL.w - 1))]) >> 7))) >> 8 : 0
      thicks[line * w + col] = thick > 255 ? 255 : thick
    }
  }
  return thicks
}

/* Where a row of the screen runs through a sheet that is turned: the first and last steps at which `from + k * step` is within 0 and `size`. */
let first = 0
let last = 0
function clip(from: number, step: number, size: number): void {
  if (Math.abs(step) < 1e-9) {
    if (from < 0 || from >= size) {
      last = first - 1
    }
    return
  }
  const a = -from / step
  const b = (size - 1e-6 - from) / step
  first = Math.max(first, Math.ceil(Math.min(a, b)))
  last = Math.min(last, Math.floor(Math.max(a, b)))
}

function drawTail(fb: Framebuffer, kind: TailKind, m0: number, cx: number, cy: number, r: number, star: Light, power: number, time: number, whole: boolean): void {
  const look = TAIL[kind]
  const sheet = tailSheet(kind)
  const { w, data, top, foot, start, end } = sheet
  const inks = tailInk(kind)
  const curls = curlSheet()
  const { pixels, width, height } = fb
  const reach = Math.ceil((look.long + 1) * r)
  const hidden = whole && r > 3 ? (r - 2) ** 2 : 0
  const strong = power * (1 + SMALL_TAIL.more * Math.max(0, 1 - r / SMALL_TAIL.px))
  const ax = -star.x / r
  const ay = -star.y / r
  const along = TAIL_SHEET.along
  const across = TAIL_SHEET.across
  const stepU = ax * along
  const stepV = -ay * across
  const kept = Math.round(256 * strong * (1 - look.curl))
  const more = Math.round(256 * strong * look.curl)
  const drift = CURL.w - 1 - (Math.floor((time * look.drift * along + (hash32(Math.floor(m0 * 1e8), 7) & 255)) % CURL.w) & (CURL.w - 1))
  const lay = r > SHEET_FIRST_PX ? layThick : layGas
  const gas = r > SHEET_FIRST_PX ? thickSheet(sheet, (-cx * ax - cy * ay + TAIL_SHEET.from) * along, (cx * ay - cy * ax + TAIL_SHEET.half) * across, stepU, stepV, width, height, drift, kept, more) : data
  const row: GasRow = { pixels, data: gas, inks, curls, w, stepU: (stepU * FINE) | 0, stepV: (stepV * FINE) | 0, drift, kept, more, at: 0, grid: 0 }
  for (let y = Math.max(0, Math.floor(cy - reach)); y < Math.min(height, cy + reach); y++) {
    const dy = y + 0.5 - cy
    const u0 = ((0.5 - cx) * ax + dy * ay + TAIL_SHEET.from) * along
    const v0 = (-(0.5 - cx) * ay + dy * ax + TAIL_SHEET.half) * across
    first = 0
    last = width - 1
    clip(u0 - 0.5 - start, stepU, end - start - 1)
    clip(v0 - 0.5 - top, stepV, foot - top - 1)
    /* What its own ball will hide is left out. */
    const chord = dy * dy < hidden ? Math.sqrt(hidden - dy * dy) : 0
    const behind = chord > 0 ? Math.min(last, Math.ceil(cx - chord)) : last
    row.at = y * width
    row.grid = (y & 3) * 4
    lay(row, first, behind, u0 + first * stepU, v0 + first * stepV)
    if (behind < last) {
      const beyond = Math.max(first, Math.floor(cx + chord))
      lay(row, beyond, last, u0 + beyond * stepU, v0 + beyond * stepV)
    }
  }
}

/* A stretch of one row of a tail. */
interface GasRow {
  pixels: Uint8Array
  data: Uint8Array
  inks: Uint8Array
  curls: Uint8Array
  w: number
  stepU: number
  stepV: number
  drift: number
  kept: number
  more: number
  at: number
  grid: number
}

function layGas({ pixels, data, inks, curls, w, stepU, stepV, drift, kept, more, at, grid }: GasRow, from: number, to: number, u0: number, v0: number): void {
  let u = (u0 * FINE) | 0
  let v = (v0 * FINE) | 0
  for (let x = from; x <= to; x++) {
    const b = grid + (x & 3)
    const col = (u + BETWEEN_U[b]) >> FINE_BITS
    const line = (v + BETWEEN_V[b]) >> FINE_BITS
    const gas = data[line * w + col]
    if (gas > GAS_LEAST) {
      const curl = curls[((line & (CURL.h - 1)) << 8) | ((col + drift) & (CURL.w - 1))]
      const thick = (gas * (kept + ((more * curl) >> 7))) >> 8
      const ink = inks[((thick > 255 ? 255 : thick) << 4) | b]
      if (ink !== CLEAR) {
        pixels[at + x] = ink
      }
    }
    u += stepU
    v += stepV
  }
}

/* The same off a sheet of `thickSheet`, one of the grid's four columns after the other. */
function layThick({ pixels, data, inks, w, stepU, stepV, at, grid }: GasRow, from: number, to: number, u0: number, v0: number): void {
  const last = at + to
  for (let k = 0; k < 4; k++) {
    const b = grid + ((from + k) & 3)
    let u = ((u0 * FINE) | 0) + k * stepU + BETWEEN_U[b]
    let v = ((v0 * FINE) | 0) + k * stepV + BETWEEN_V[b]
    for (let p = at + from + k; p <= last; p += 4) {
      const ink = inks[(data[(v >> FINE_BITS) * w + (u >> FINE_BITS)] << 4) | b]
      if (ink !== CLEAR) {
        pixels[p] = ink
      }
      u += 4 * stepU
      v += 4 * stepV
    }
  }
}

/* Lumps that boiled off, drifting out along the tail and gone at its end, each lit by the star. */
function drawPebbles(fb: Framebuffer, kind: TailKind, m0: number, cx: number, cy: number, r: number, star: Light, power: number, time: number): void {
  const look = TAIL[kind]
  const count = Math.round(look.pebbles * Math.min(1, Math.max(PEBBLE.least, r / PEBBLE.fullPx)))
  const size = r >= PEBBLE.widePx ? 2 : 1
  const seed = hash32(Math.floor(m0 * 1e8), 0x70656262)
  for (let k = 0; k < count; k++) {
    const part = (hash32(seed, k) * UNIT + (time * PEBBLE.drift) / look.long) % 1
    if (hash32(seed, k + 500) * UNIT > power * 1.3 - part) {
      continue
    }
    const s = PEBBLE.from + part * (look.long - PEBBLE.from) * 0.85
    const w = look.bend * s * s + (hash32(seed, k + 100) * UNIT + hash32(seed, k + 200) * UNIT - 1) * (look.wide + look.opens * s)
    const x = Math.floor(cx + (-star.x * s + star.y * w) * r)
    const y = Math.floor(cy + (-star.y * s - star.x * w) * r)
    const ink = PEBBLE_INKS[hash32(seed, k + 300) % PEBBLE_INKS.length]
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        fb.set(x + i, y + j, ink)
      }
    }
  }
}

/* What streams off a world, to be drawn before the world itself and all that stands before it. */
export function drawWearTail(fb: Framebuffer, { m0 }: World, { air, dust, core }: Wear, cx: number, cy: number, r: number, star: Light, alpha: number, time = flow()): void {
  const size = r * (1 - CORE_BALL.shrinks * core)
  const whole = alpha >= 1
  if (air > 0) {
    drawTail(fb, 'air', m0, cx, cy, size, star, air * alpha, time, whole)
  }
  if (core > 0) {
    drawTail(fb, 'core', m0, cx, cy, size, star, core * alpha, time, whole)
  }
  if (dust > 0) {
    drawTail(fb, 'dust', m0, cx, cy, r, star, dust * alpha, time, whole)
    drawPebbles(fb, 'dust', m0, cx, cy, r, star, dust * alpha, time)
  }
}

/* How far its tail reaches from its middle, in px. */
export function wearReachPx(wear: Wear | null, r: number): number {
  return wear === null ? 0 : r * Math.max(wear.air > 0 ? TAIL.air.long : 0, wear.dust > 0 ? TAIL.dust.long : 0, wear.core > 0 ? TAIL.core.long : 0, ballShare(wear))
}

/* Keeps names off the bright part of its tail. */
export function tailTag(discs: TagDisc[] | null, { air, dust }: Wear, x: number, y: number, r: number, star: Light): void {
  if (Math.max(air, dust) >= TAIL_TAG.from && r >= TAIL_TAG.fromPx) {
    discs?.push({ x: x - star.x * r * TAIL_TAG.out, y: y - star.y * r * TAIL_TAG.out, r: r * TAIL_TAG.wide })
  }
}

function drawBall(fb: Framebuffer, { size, shade, cover }: BallSheet, inks: Uint8Array, cx: number, cy: number, r: number, star: Light, share: number): void {
  const { pixels, width, height } = fb
  const k = size / 2 / r
  const mid = size / 2
  const stepU = (-star.x * k * FINE) | 0
  const stepV = (star.y * k * FINE) | 0
  const limit = Math.round(256 * share)
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(height, Math.ceil(cy + r)); y++) {
    const dy = y + 0.5 - cy
    const half = Math.sqrt(Math.max(0, r * r - dy * dy))
    const from = Math.max(0, Math.ceil(cx - half - 0.5))
    const to = Math.min(width - 1, Math.floor(cx + half - 0.5))
    let u = ((mid + ((from + 0.5 - cx) * -star.x - dy * star.y) * k) * FINE) | 0
    let v = ((mid + ((from + 0.5 - cx) * star.y - dy * star.x) * k) * FINE) | 0
    const row = y * width
    const grid = (y & 3) * 4
    for (let x = from; x <= to; x++, u += stepU, v += stepV) {
      const b = grid + (x & 3)
      const at = ((v + BETWEEN_V[b]) >> FINE_BITS) * size + ((u + BETWEEN_U[b]) >> FINE_BITS)
      if ((cover[at] * limit) >> 8 > BAYER[b]) {
        pixels[row + x] = inks[(shade[at] << 4) | b]
      }
    }
  }
}

/* The world itself: its own globe, or as much of the ball that takes its place as it wears. `globe` draws it at a radius. */
export function drawWorn(fb: Framebuffer, { m0 }: World, wear: Wear | null, cx: number, cy: number, r: number, star: Light, alpha: number, globe: (r: number) => void): void {
  if (wear === null || (wear.puff <= 0 && wear.core <= 0)) {
    globe(r)
    return
  }
  const puffed = wear.puff > 0
  const size = r * ballShare(wear)
  const share = puffed ? Math.min(1, wear.puff / PUFF_BALL.hides) : smooth(CORE_BALL.from, CORE_BALL.to, wear.core)
  if (share < 1) {
    globe(puffed ? r : size)
  }
  if (share > 0) {
    drawBall(fb, ballSheet(puffed ? 'puff' : 'core', m0, size), puffed ? puffInks : coreInks, Math.round(cx), Math.round(cy), size, star, share * alpha)
  }
}
