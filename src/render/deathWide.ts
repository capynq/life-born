import { smoothstep } from './bangFx'
import { LAMP_STEP, PLACE_BIAS, type PackedCells, type Clearing, type SheetCells, type SheetWindow } from './deathCells'
import { ALL_COLD, ALL_HOT, BROAD_CELLS, BROAD_FROM_PX, BROAD_GAIN, FINE_GAIN, HUE_FRAY, MIST, MIST_FADES, MIST_HUE, MIST_TO, PRESS_FROM, TILE, WIDE_BLOCK } from './deathDetail.constants'
import { detailTile, octavesAt, type Octave } from './deathDetail'
import { HUE_FIRE, HUE_GAS, HUE_WIND } from './deathPaint.constants'
import { PAINTING_SPAN } from './death.constants'
import type { PaintingLevel } from './deathPaintings'
import type { DeathPose } from './deathShape'
import { openedAt, pressed, strandRow, strandsAt, threadRow } from './deathStrands'

const FIXED = 65536
const UNIT = 1 / FIXED
/* Sums of strengths are kept in 256ths in the inner loop, which works in whole numbers alone. */
const FINE = 256
const PRESSED = Uint8Array.from({ length: 4096 }, (_, k) => Math.round(k > PRESS_FROM ? pressed(k) : k))
const MIXED = 255

let gains = new Int32Array(0)
let upper = new Float32Array(0)
let lower = new Float32Array(0)
let upperCold = new Float32Array(0)
let lowerCold = new Float32Array(0)
let broads = new Int32Array(0)
let veils = new Int32Array(0)
let places = new Int32Array(0)
let lefts = new Int32Array(0)
let falls = new Int32Array(0)
let slopes = new Int32Array(0)
let bends = new Int32Array(0)
let colours = new Uint8Array(0)

interface Wide {
  level: PaintingLevel
  pose: DeathPose
  radius: number
  broad: readonly Octave[]
  broadShare: number
  clearing: Clearing
  window: SheetWindow
  block: number
  /* The faint gas that fills the cloud, whatever its painting leaves empty: its strength and how far out it reaches. */
  mist: number
  mistTo: number
  /* Where it is hot and where cold. */
  veil: readonly Octave[]
}

/* One row of block corners: the painted gas, broken up by the broad threads and opened round the star, and how cold it is. */
function cornerRow(w: Wide, y: number, n: number, values: Float32Array, cold: Float32Array): number {
  const { texels, size } = w.level
  const { pose, block, clearing, broadShare } = w
  if (broadShare > 0) {
    threadRow(broads, w.broad, 1 - broadShare + broadShare * BROAD_GAIN.least, broadShare * (BROAD_GAIN.most - BROAD_GAIN.least), w.window.x0, y, n, block)
  }
  if (w.mist > 0) {
    threadRow(veils, w.veil, 0, 1, w.window.x0, y, n, block)
  }
  const scale = size / (PAINTING_SPAN * w.radius)
  const mid = size / 2 - 0.5
  const x0 = w.window.x0
  const stepX = pose.mirror * pose.cos * scale
  const stepY = -pose.mirror * pose.sin * scale
  let u = y * pose.sin * scale + x0 * stepX + mid
  let v = y * pose.cos * scale + x0 * stepY + mid
  const { mistTo } = w
  const mistFrom = MIST_FADES * mistTo
  let most = 0
  for (let k = 0; k < n; k++, u += stepX * block, v += stepY * block) {
    const i = Math.floor(u)
    const j = Math.floor(v)
    values[k] = 0
    cold[k] = 0
    if (i < 0 || j < 0 || i >= size - 1 || j >= size - 1) {
      continue
    }
    const at = j * size + i
    const a = texels[at]
    const b = texels[at + 1]
    const c = texels[at + size]
    const d = texels[at + size + 1]
    const fx = u - i
    const fy = v - j
    const wa = (1 - fx) * (1 - fy)
    const wb = fx * (1 - fy)
    const wc = (1 - fx) * fy
    const wd = fx * fy
    let value = (a & 255) * wa + (b & 255) * wb + (c & 255) * wc + (d & 255) * wd
    const x = x0 + k * block
    const r = Math.sqrt(x * x + y * y)
    const painted = value
    const mist = r < mistFrom ? w.mist : r < mistTo ? w.mist * (1 - smoothstep(mistFrom, mistTo, r)) : 0
    value += mist
    if (value <= 0) {
      continue
    }
    if (clearing.share > 0 && r < clearing.to) {
      value *= openedAt(clearing, r)
    }
    if (broadShare > 0) {
      value *= broads[k] * UNIT
    }
    values[k] = value
    let chill = (a > 255 ? wa : 0) + (b > 255 ? wb : 0) + (c > 255 ? wc : 0) + (d > 255 ? wd : 0) + (a >> 8 === HUE_WIND ? HUE_WIND : 0)
    if (mist > 0) {
      chill = (chill * painted + smoothstep(MIST_HUE.from, MIST_HUE.to, veils[k] * UNIT) * mist) / (painted + mist)
    }
    cold[k] = chill
    most = Math.max(most, value)
  }
  return most
}

function room(across: number, corners: number): void {
  if (gains.length < across) {
    gains = new Int32Array(across)
  }
  if (upper.length < corners) {
    upper = new Float32Array(corners)
    lower = new Float32Array(corners)
    upperCold = new Float32Array(corners)
    lowerCold = new Float32Array(corners)
    broads = new Int32Array(corners)
    veils = new Int32Array(corners)
    places = new Int32Array(corners)
    lefts = new Int32Array(corners)
    falls = new Int32Array(corners)
    slopes = new Int32Array(corners)
    bends = new Int32Array(corners)
    colours = new Uint8Array(corners)
  }
}

/* The blocks of a row in which anything can show, each with its strength's first value and how that changes across and down, and its colour where it is all of one. */
function planSpans(cols: number, block: number, faintest: number): number {
  let n = 0
  for (let k = 0; k < cols; k++) {
    const a = upper[k]
    const b = upper[k + 1]
    const c = lower[k]
    const d = lower[k + 1]
    if (a < faintest && b < faintest && c < faintest && d < faintest) {
      continue
    }
    const coldest = Math.max(upperCold[k], upperCold[k + 1], lowerCold[k], lowerCold[k + 1])
    const hottest = Math.min(upperCold[k], upperCold[k + 1], lowerCold[k], lowerCold[k + 1])
    places[n] = k
    lefts[n] = Math.round(FINE * a)
    falls[n] = Math.round((FINE * (c - a)) / block)
    slopes[n] = Math.round((FINE * (b - a)) / block)
    bends[n] = Math.round((FINE * (d - c - b + a)) / (block * block))
    colours[n] = coldest <= ALL_HOT ? HUE_FIRE : hottest >= ALL_COLD ? iceOf(k) : MIXED
    n++
  }
  return n
}

function iceOf(k: number): number {
  return upperCold[k] >= HUE_WIND ? HUE_WIND : HUE_GAS
}

/* Where hot gas meets cold, the threads fray the edge. */
function frayed(k: number, fx: number, fy: number, gain: number): number {
  const left = upperCold[k] + (lowerCold[k] - upperCold[k]) * fy
  const right = upperCold[k + 1] + (lowerCold[k + 1] - upperCold[k + 1]) * fy
  const chill = left + (right - left) * fx
  return chill + (gain / FINE - 1) * HUE_FRAY * chill * Math.max(0, 1 - chill) > 0.5 ? iceOf(k) : HUE_FIRE
}

/* A cloud drawn larger than its painting: only the part in the window, the painting read a few pixels apart, for by then it is smooth, and the threads at every pixel. `bars` are the strengths under which each place of the dither shows nothing; whole blocks under the least of them are passed over. The window is one of whole blocks counted from the star, so a pan never moves them against the cloud, and what it holds is added to the cells. */
export function bakeWide(cells: PackedCells, lamps: SheetCells, level: PaintingLevel, pose: DeathPose, radius: number, seed: number, window: SheetWindow, clearing: Clearing, bars: Int32Array): void {
  const faintest = bars[0]
  const block = WIDE_BLOCK
  const across = window.x1 - window.x0 + 1
  const down = window.y1 - window.y0 + 1
  const cols = Math.ceil(across / block)
  const wide: Wide = { level, pose, radius, broad: octavesAt(radius, BROAD_CELLS, seed ^ 1), broadShare: detailTile() === null ? 0 : smoothstep(BROAD_FROM_PX[0], BROAD_FROM_PX[1], radius), clearing, window, block, mist: 255 * MIST * clearing.mist, mistTo: MIST_TO * radius, veil: [{ step: (MIST_HUE.scale * TILE) / radius, atX: TILE / 3, atY: TILE / 5, weight: 1 }] }
  const { octaves, share } = strandsAt(radius, seed)
  const most = 1 - share + share * FINE_GAIN.most
  cells.reserve(across * down + 1)
  lamps.reserve((Math.ceil(across / LAMP_STEP) + 1) * (Math.ceil(down / LAMP_STEP) + 1))
  room(across, cols + 1)
  let topMost = cornerRow(wide, window.y0, cols + 1, upper, upperCold)
  const { at, key } = cells
  let n = cells.count
  for (let row = 0; row * block < down; row++) {
    const y = window.y0 + row * block
    const bottomMost = cornerRow(wide, y + block, cols + 1, lower, lowerCold)
    if (Math.max(topMost, bottomMost) * most >= faintest) {
      gatherLamps(lamps, window, row, cols, block, faintest / most)
      const spans = planSpans(cols, block, faintest / most)
      const first = spans === 0 ? 0 : places[0] * block
      const last = spans === 0 ? 0 : Math.min(across, (places[spans - 1] + 1) * block)
      for (let q = 0; spans > 0 && q < block && row * block + q < down; q++) {
        const place = ((y + q) & 3) * 4
        const line = (y + q - cells.y0 + PLACE_BIAS) * FIXED + PLACE_BIAS + window.x0 - cells.x0
        strandRow(gains, octaves, share, window.x0 + first, y + q, last - first)
        for (let s = 0; s < spans; s++) {
          const from = places[s] * block
          const to = Math.min(across, from + block)
          const colour = colours[s]
          const slope = slopes[s]
          let strength = lefts[s]
          lefts[s] += falls[s]
          slopes[s] += bends[s]
          for (let x = from; x < to; x++, strength += slope) {
            const gain = gains[x - first] >> 8
            const strong = PRESSED[(strength * gain) >> 16]
            const spot = place + ((window.x0 + x) & 3)
            if (strong < bars[spot]) {
              continue
            }
            at[n] = line + x
            key[n] = ((colour === MIXED ? frayed(places[s], (x - from) / block, q / block, gain) : colour) << 12) | (strong << 4) | spot
            n++
          }
        }
      }
    }
    topMost = bottomMost
    ;[upper, lower] = [lower, upper]
    ;[upperCold, lowerCold] = [lowerCold, upperCold]
  }
  cells.count = n
}

function gatherLamps(lamps: SheetCells, window: SheetWindow, row: number, cols: number, block: number, faintest: number): void {
  const stride = LAMP_STEP / block
  if (row % stride !== 0) {
    return
  }
  for (let k = 0; k < cols; k += stride) {
    if (upper[k] >= faintest) {
      const n = lamps.count++
      lamps.dx[n] = window.x0 + k * block
      lamps.dy[n] = window.y0 + row * block
      lamps.value[n] = Math.min(255, upper[k])
      lamps.hue[n] = upperCold[k] >= HUE_WIND ? HUE_WIND : upperCold[k] > 0.5 ? HUE_GAS : HUE_FIRE
    }
  }
}
