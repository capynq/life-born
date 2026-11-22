import { B_CRIT, R_DISC_OUT, R_ISCO, discCrossing, discFlux, discView, orbitTable, redshift, type DiscHit } from './closeHoleOrbit'

/* Per shadow size, a pixel-exact table of the disc image in the canonical view: spin axis up, observer above the disc.
   Cell (i, j) is the pixel whose centre sits at offset (x0 + i + 0.5, y0 + j + 0.5) from the hole centre, y down. Only
   the first crossing that lands on the opaque disc is kept. Pixels on an image edge or near the photon ring are
   supersampled, so cover is the disc's share of the pixel and logP / logM the log10 of the mean F(r) g^4 over the
   covered part, for each sense of rotation. */

export const N_ANN = 40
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

export function buildHoleTable(size: number, inclination: number): HoleTable {
  const orbits = orbitTable()
  const view = discView(inclination)
  const scale = size / B_CRIT
  const half = Math.ceil((R_DISC_OUT + 2.5) * scale)
  const side = 2 * half
  const n = side * side
  const coarse = new Int8Array(n).fill(-1)
  const hit: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
  for (let j = 0; j < side; j++) {
    const beta = -(j - half + 0.5) / scale
    for (let i = 0; i < side; i++) {
      if (discCrossing(orbits, view, (i - half + 0.5) / scale, beta, hit)) {
        coarse[j * side + i] = hit.order
      }
    }
  }
  const cover = new Float32Array(n)
  const logP = new Float32Array(n).fill(NO_LIGHT)
  const logM = new Float32Array(n).fill(NO_LIGHT)
  const order = new Uint8Array(n)
  const ann = new Uint8Array(n)
  const azi = new Uint16Array(n)
  const rMid = new Float32Array(n)
  const acc: Accum = { hits: 0, sumP: 0, sumM: 0, orders: [0, 0, 0], sumR: 0, azimuth: 0, near: Infinity }
  const ringIn = (B_CRIT - RING_FINE_IN) * scale
  const ringOut = (B_CRIT + RING_FINE_OUT) * scale
  let minI = side
  let maxI = -1
  let minJ = side
  let maxJ = -1
  for (let j = 0; j < side; j++) {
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
          if (discCrossing(orbits, view, (dx + ox) / scale, -(dy + oy) / scale, hit)) {
            addHit(acc, hit, ox * ox + oy * oy)
          }
        }
      }
      if (acc.hits === 0) {
        continue
      }
      cover[k] = acc.hits / (fine * fine)
      logP[k] = Math.log10(acc.sumP / acc.hits)
      logM[k] = Math.log10(acc.sumM / acc.hits)
      order[k] = acc.orders[0] > 0 ? 0 : acc.orders[1] >= acc.orders[2] ? 1 : 2
      rMid[k] = acc.sumR / acc.hits
      ann[k] = annulusOf(rMid[k])
      azi[k] = aziOf(acc.azimuth)
      minI = Math.min(minI, i)
      maxI = Math.max(maxI, i)
      minJ = Math.min(minJ, j)
      maxJ = Math.max(maxJ, j)
    }
  }
  return crop({ size, scale, inclination, x0: -half, y0: -half, w: side, h: side, cover, logP, logM, order, ann, azi, rMid }, minI, maxI, minJ, maxJ)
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
