import { BAYER, clamp, mix, packed, smooth, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import type { Here } from '../../here'
import { ABOUT, BLOCK, CLOUD, GROW, HAZE, RIM, SHUT, VEIL } from './clouds.constants'
import { cloud } from '../puff'

/* Two sheets of the same noise, one turned against the other, so that nothing is seen to repeat. */
const thickAt = (x: number, y: number): number => cloud(x * 0.31 + 4000, y * 0.31 + 4000) * 0.6 + cloud(x * 0.62 - y * 0.47 + 4000, x * 0.47 + y * 0.62 + 4000) * 0.4

const hazeOf = (dust: RGB): RGB[] => HAZE.map((k) => [Math.min(255, dust[0] * k), Math.min(255, dust[1] * k), Math.min(255, dust[2] * k)])

/* How far beyond the made ground a cell of the screen lies; cloud covers its edge, and reaches in over it in tongues, `reach` of them. */
function beyond({ ground, view: v }: Here, x: number, y: number, reach: number): number {
  if (ground === null) {
    return -1
  }
  const left = v.sx - v.cx * v.z
  const top = v.sy + (6 - v.cy) * v.z
  const over = Math.max(left - x, x - left - ground.w * v.z, top - y, y - top - (ground.h - 12) * v.z)
  if (over < -RIM.in - RIM.torn) {
    return over
  }
  const [i, j] = [((x - left) / v.z) * RIM.fine, ((y - top) / v.z) * RIM.fine]
  const n = cloud(i, j)
  const wave = cloud(j * RIM.finer + 900, i * RIM.finer + 900) * RIM.waves
  return over + wave + Math.max(RIM.least, (RIM.in + (n - 0.5) * RIM.torn) * reach)
}

/* Where cloud may be seen: the round of the world while its rim is in the picture. */
export interface Rim {
  x: number
  y: number
  r: number
}

/* What was read of the cloud along one row: how thick, and how lit. */
interface Line {
  e: Float32Array
  lit: Float32Array
}

/* What one cloud is painted with: its three inks, where it may be seen, and how far apart it was read. */
interface Cloth {
  inks: readonly number[]
  rim: Rim
  block: number
}

interface Veil {
  cut: number
  scale: number
  hole: number
  late: boolean
  reach: number
  over: Over
}

/* Where she is on the screen, how far the cloud has run by below her, and how far it is shut under her too, without a gap. */
export interface Over {
  x: number
  y: number
  ran: { x: number; y: number }
  shut: number
}

/* How thick the cloud is over a cell, and how much of the sun its lit side takes. */
function veilAt(v: Veil, here: Here, i: number, j: number, out: Line, k: number): void {
  const dx = i - here.view.sx
  const dy = (j - here.view.sy) * 1.25
  const x = dx * v.scale + v.over.ran.x
  const y = dy * v.scale + v.over.ran.y
  const n = thickAt(x, y)
  let e = n - v.cut
  if (v.hole > 0) {
    e -= clamp((v.hole - Math.sqrt(dx * dx + dy * dy) * (0.45 + n * 1.1)) / (v.hole * 0.45 + 1)) * 0.95 * clamp(v.hole / 70)
  }
  const sx = i - v.over.x
  const sy = (j - v.over.y) * 1.2
  const near = sx * sx + sy * sy
  e -= near < ABOUT * ABOUT ? (1 - Math.sqrt(near) / ABOUT) * 0.45 * (1 - v.over.shut) : 0
  if (v.late) {
    e = mix(e, Math.max(e, RIM.thick), smooth(0, RIM.soft, beyond(here, i, j, v.reach)))
  }
  out.e[k] = e
  if (e > -0.12) {
    const off = 7 * v.scale
    out.lit[k] = (n - thickAt(x + off, y + off)) * 1.5 + 0.5 * Math.min(0.3, e)
  } else {
    out.lit[k] = 0
  }
}

/* What a world's cloud is made of: water, or haze of its own dust. */
export interface Weather {
  readonly dry: boolean
  readonly dust: RGB
}

/* The cloud she falls through, which opens from the place she falls to. */
export function paintClouds(p: Screen, here: Here, q: number, over: Over, rim: Rim, { dry, dust }: Weather): void {
  if (q <= VEIL.from || q >= VEIL.gone) {
    return
  }
  const thick = smooth(VEIL.from, VEIL.close, q) * (1 - smooth(VEIL.open, VEIL.to, q))
  const v: Veil = { cut: 1 - thick * (0.74 + SHUT.more * over.shut * (1 - smooth(SHUT.from, SHUT.to, q))), scale: Math.exp((0.5 - q) * GROW), hole: smooth(VEIL.hole, VEIL.clear, q) * Math.hypot(p.w, p.h) * 0.62, late: q > 0.4, reach: 1 - smooth(RIM.from, RIM.to, q), over }
  const inks = (dry ? hazeOf(dust) : CLOUD).map((c) => packed(c[0], c[1], c[2]))
  const block = v.scale > BLOCK.small ? BLOCK.fine : BLOCK.wide
  const cloth: Cloth = { inks, rim, block }
  const n = Math.ceil(p.w / block) + 1
  let [up, low] = linesOf(n)
  read(v, here, 0, n, block, up)
  for (let j = 0; j < p.h; j += block) {
    read(v, here, j + block, n, block, low)
    for (let y = j; y < Math.min(p.h, j + block); y++) {
      paintLine(p, y, (y - j) / block, up, low, cloth)
    }
    const spent = up
    up = low
    low = spent
  }
}

/* Two lines to read the cloud into, kept from frame to frame. */
const kept: Line[] = []

function linesOf(n: number): [Line, Line] {
  if (kept.length === 0 || kept[0].e.length < n) {
    kept[0] = { e: new Float32Array(n), lit: new Float32Array(n) }
    kept[1] = { e: new Float32Array(n), lit: new Float32Array(n) }
  }
  return [kept[0], kept[1]]
}

function read(v: Veil, here: Here, j: number, n: number, block: number, out: Line): void {
  for (let k = 0; k < n; k++) {
    veilAt(v, here, k * block, j, out, k)
  }
}

/* The most the dither lowers or raises the cloud's thickness, and the thickness that is half seen. */
const GRAIN = 0.035
const HALF = 0.05

/* One row of cells between two lines on which the cloud was read; each cell has its own dither. Where the cloud is clear from one reading to the next, nothing is done. */
function paintLine(p: Screen, y: number, t: number, up: Line, low: Line, { inks, rim, block }: Cloth): void {
  const { px32, w } = p
  const half = Math.sqrt(Math.max(0, rim.r * rim.r - (y - rim.y) ** 2))
  const from = Math.max(0, Math.ceil(rim.x - half))
  const to = Math.min(w, Math.floor(rim.x + half) + 1)
  const by = (y & 3) << 2
  for (let k = Math.floor(from / block); k * block < to; k++) {
    const a = up.e[k] + (low.e[k] - up.e[k]) * t
    const b = up.e[k + 1] + (low.e[k + 1] - up.e[k + 1]) * t
    if (a <= -GRAIN && b <= -GRAIN) {
      continue
    }
    const c = up.lit[k] + (low.lit[k] - up.lit[k]) * t
    const d = up.lit[k + 1] + (low.lit[k + 1] - up.lit[k + 1]) * t
    const x0 = k * block
    const end = Math.min(to, x0 + block)
    for (let i = Math.max(from, x0); i < end; i++) {
      const s = (i - x0) / block
      const grain = BAYER[by | (i & 3)] - 0.5
      const e = a + (b - a) * s + grain * GRAIN * 2
      if (e <= 0) {
        continue
      }
      const lit = c + (d - c) * s + grain * 0.08
      const ink = inks[lit > 0.14 ? 0 : lit > 0.02 ? 1 : 2]
      px32[y * w + i] = e < HALF ? blend(px32[y * w + i], ink) : ink
    }
  }
}

/* Two colours in equal parts. */
const blend = (a: number, b: number): number => ((((a ^ b) & 0xfefefe) >>> 1) + (a & b)) | 0xff000000
