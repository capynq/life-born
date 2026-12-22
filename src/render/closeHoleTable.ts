import { B_CRIT, R_DISC_OUT, R_ISCO, discCrossing, discFlux, discView, orbitTable, redshift, type DiscHit } from './closeHoleOrbit'

/* Per shadow size, a pixel-exact table of the disc image in the canonical view: spin axis up, observer above the disc.
   Cell (i, j) is the pixel whose centre sits at offset (x0 + i + 0.5, y0 + j + 0.5) from the hole centre, y down. Only
   the first crossing that lands on the disc is kept; at the thin rim (discOpacity) a Bayer threshold per sample (mirror-symmetric in x) lets the ray pass on to a later crossing instead. Pixels on an image edge or near the photon ring are
   supersampled, so cover is the disc's share of the pixel and logP / logM the log10 of the mean F(r) g^4 over the
   covered part, for each sense of rotation. */

export const N_ANN = 128
export const TEX_N = 256
export const NO_LIGHT = -99
const RING_FINE_IN = 0.4
const RING_FINE_OUT = 2.5
const FINE_RING = 4
const FINE_EDGE = 3

export interface HoleTable {
  size: number
  scale: number
  inclination: number
  x0: number
  y0: number
  w: number
  h: number
  cover: Float32Array
  logP: Float32Array
  logM: Float32Array
  order: Uint8Array
  ann: Uint8Array
  azi: Uint16Array
  rMid: Float32Array
}

interface Accum {
  hits: number
  sumP: number
  sumM: number
  orders: [number, number, number]
  sumR: number
  azimuth: number
  near: number
}

function annulusOf(r: number): number {
  const a = Math.floor(((r - R_ISCO) / (R_DISC_OUT - R_ISCO)) * N_ANN)
  return a < 0 ? 0 : a >= N_ANN ? N_ANN - 1 : a
}

function aziOf(azimuth: number): number {
  return Math.floor(((azimuth / (2 * Math.PI)) % 1 + 1) * TEX_N) & (TEX_N - 1)
}

export function annulusRadius(a: number): number {
  return R_ISCO + ((a + 0.5) / N_ANN) * (R_DISC_OUT - R_ISCO)
}

function addHit(acc: Accum, hit: DiscHit, d2: number): void {
  const f = discFlux(hit.r)
  const gp = redshift(hit.r, hit.doppler, 1)
  const gm = redshift(hit.r, hit.doppler, -1)
  acc.hits++
  acc.sumP += f * gp * gp * gp * gp
  acc.sumM += f * gm * gm * gm * gm
  acc.orders[hit.order]++
  acc.sumR += hit.r
  if (d2 < acc.near) {
    acc.near = d2
    acc.azimuth = hit.azimuth
  }
}

/* The table is built in row slices so a large rung can be spread over frames; running every slice at once gives the same table as one pass. */
export class HoleTableBuild {
  readonly size: number
  private readonly inclination: number
  private readonly orbits = orbitTable()
  private readonly view: ReturnType<typeof discView>
  private readonly scale: number
  private readonly half: number
  private readonly side: number
  private readonly coarse: Int8Array
  private readonly cover: Float32Array
  private readonly logP: Float32Array
  private readonly logM: Float32Array
  private readonly order: Uint8Array
  private readonly ann: Uint8Array
  private readonly azi: Uint16Array
  private readonly rMid: Float32Array
  private readonly acc: Accum = { hits: 0, sumP: 0, sumM: 0, orders: [0, 0, 0], sumR: 0, azimuth: 0, near: Infinity }
  private readonly hit: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
  private row = 0
  private pass: 0 | 1 = 0
  private minI: number
  private maxI = -1
  private minJ: number
  private maxJ = -1
  private result: HoleTable | null = null

  constructor(size: number, inclination: number) {
    this.size = size
    this.inclination = inclination
    this.view = discView(inclination)
    this.scale = size / B_CRIT
    this.half = Math.ceil((R_DISC_OUT + 2.5) * this.scale)
    this.side = 2 * this.half
    const n = this.side * this.side
    this.coarse = new Int8Array(n).fill(-1)
    this.cover = new Float32Array(n)
    this.logP = new Float32Array(n).fill(NO_LIGHT)
    this.logM = new Float32Array(n).fill(NO_LIGHT)
    this.order = new Uint8Array(n)
    this.ann = new Uint8Array(n)
    this.azi = new Uint16Array(n)
    this.rMid = new Float32Array(n)
    this.minI = this.side
    this.minJ = this.side
  }

  get cells(): number {
    return this.side * this.side * 2
  }

  get done(): boolean {
    return this.result !== null
  }

  /* Advances by about `cellBudget` cells; returns whether the table is finished. */
  step(cellBudget: number): boolean {
    let left = cellBudget
    while (this.result === null && left > 0) {
      if (this.pass === 0) {
        this.coarseRow(this.row)
      } else {
        this.fineRow(this.row)
      }
      left -= this.side
      this.row++
      if (this.row === this.side) {
        this.row = 0
        if (this.pass === 0) {
          this.pass = 1
        } else {
          this.result = crop({ size: this.size, scale: this.scale, inclination: this.inclination, x0: -this.half, y0: -this.half, w: this.side, h: this.side, cover: this.cover, logP: this.logP, logM: this.logM, order: this.order, ann: this.ann, azi: this.azi, rMid: this.rMid }, this.minI, this.maxI, this.minJ, this.maxJ)
        }
      }
    }
    return this.result !== null
  }

  take(): HoleTable {
    while (!this.step(1 << 30)) {
      continue
    }
    return this.result as HoleTable
  }

  private coarseRow(j: number): void {
    const { side, half, scale, hit } = this
    const beta = -(j - half + 0.5) / scale
    for (let i = 0; i < side; i++) {
      if (discCrossing(this.orbits, this.view, (i - half + 0.5) / scale, beta, hit)) {
        this.coarse[j * side + i] = hit.order
      }
    }
  }

  private fineRow(j: number): void {
    const { side, half, scale, coarse, acc, hit } = this
    const ringIn = (B_CRIT - RING_FINE_IN) * scale
    const ringOut = (B_CRIT + RING_FINE_OUT) * scale
    for (let i = 0; i < side; i++) {
      const k = j * side + i
      const c = coarse[k]
      const dx = i - half + 0.5
      const dy = j - half + 0.5
      const rho = Math.hypot(dx, dy)
      const nearRing = rho >= ringIn && rho <= ringOut
      let edge = false
      if (!nearRing) {
        edge =
          (i > 0 && coarse[k - 1] !== c) ||
          (i < side - 1 && coarse[k + 1] !== c) ||
          (j > 0 && coarse[k - side] !== c) ||
          (j < side - 1 && coarse[k + side] !== c)
      }
      if (c < 0 && !nearRing && !edge) {
        continue
      }
      const fine = nearRing ? FINE_RING : edge ? FINE_EDGE : 1
      acc.hits = 0
      acc.sumP = 0
      acc.sumM = 0
      acc.orders[0] = acc.orders[1] = acc.orders[2] = 0
      acc.sumR = 0
      acc.near = Infinity
      for (let q = 0; q < fine; q++) {
        const oy = fine === 1 ? 0 : (q + 0.5) / fine - 0.5
        for (let p = 0; p < fine; p++) {
          const ox = fine === 1 ? 0 : (p + 0.5) / fine - 0.5
          if (discCrossing(this.orbits, this.view, (dx + ox) / scale, -(dy + oy) / scale, hit, Math.floor(Math.abs(dx + ox) * fine), j * fine + q)) {
            addHit(acc, hit, ox * ox + oy * oy)
          }
        }
      }
      if (acc.hits === 0) {
        continue
      }
      this.cover[k] = acc.hits / (fine * fine)
      this.logP[k] = Math.log10(acc.sumP / acc.hits)
      this.logM[k] = Math.log10(acc.sumM / acc.hits)
      this.order[k] = acc.orders[0] > 0 ? 0 : acc.orders[1] >= acc.orders[2] ? 1 : 2
      this.rMid[k] = acc.sumR / acc.hits
      this.ann[k] = annulusOf(this.rMid[k])
      this.azi[k] = aziOf(acc.azimuth)
      this.minI = Math.min(this.minI, i)
      this.maxI = Math.max(this.maxI, i)
      this.minJ = Math.min(this.minJ, j)
      this.maxJ = Math.max(this.maxJ, j)
    }
  }
}

export function buildHoleTable(size: number, inclination: number): HoleTable {
  return new HoleTableBuild(size, inclination).take()
}

function crop(t: HoleTable, minI: number, maxI: number, minJ: number, maxJ: number): HoleTable {
  if (maxI < minI) {
    return { ...t, x0: 0, y0: 0, w: 0, h: 0, cover: new Float32Array(0), logP: new Float32Array(0), logM: new Float32Array(0), order: new Uint8Array(0), ann: new Uint8Array(0), azi: new Uint16Array(0), rMid: new Float32Array(0) }
  }
  const w = maxI - minI + 1
  const h = maxJ - minJ + 1
  const out: HoleTable = {
    size: t.size,
    scale: t.scale,
    inclination: t.inclination,
    x0: t.x0 + minI,
    y0: t.y0 + minJ,
    w,
    h,
    cover: new Float32Array(w * h),
    logP: new Float32Array(w * h),
    logM: new Float32Array(w * h),
    order: new Uint8Array(w * h),
    ann: new Uint8Array(w * h),
    azi: new Uint16Array(w * h),
    rMid: new Float32Array(w * h),
  }
  for (let j = 0; j < h; j++) {
    const from = (j + minJ) * t.w + minI
    const to = j * w
    out.cover.set(t.cover.subarray(from, from + w), to)
    out.logP.set(t.logP.subarray(from, from + w), to)
    out.logM.set(t.logM.subarray(from, from + w), to)
    out.order.set(t.order.subarray(from, from + w), to)
    out.ann.set(t.ann.subarray(from, from + w), to)
    out.azi.set(t.azi.subarray(from, from + w), to)
    out.rMid.set(t.rMid.subarray(from, from + w), to)
  }
  return out
}
