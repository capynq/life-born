import type { Region } from '../../engine/region'
import type { ForceField } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { wrapDelta } from '../../sim/period'
import { enclosedTable, haloRecords, pairForceOnA, potentialAt } from './model'

const TABLE_STEPS = 256

let anchorOf = new Int32Array(0)
let anchorX = new Float64Array(0)
let anchorY = new Float64Array(0)
let gmOf = new Float64Array(0)
let massOf = new Float64Array(0)
let rtOf = new Float64Array(0)

function reserve(n: number): void {
  if (anchorOf.length >= n) {
    return
  }
  anchorOf = new Int32Array(n)
  anchorX = new Float64Array(n)
  anchorY = new Float64Array(n)
  gmOf = new Float64Array(n)
  massOf = new Float64Array(n)
  rtOf = new Float64Array(n)
}

function pullAll(region: Region, h: number, table: Float64Array, soft2: number, size: number): void {
  const { bodies } = region
  const { x, y, mass, kind, ax, ay, count } = bodies
  const a = anchorOf[h]
  const xa = anchorX[h]
  const ya = anchorY[h]
  const gm = gmOf[h]
  const M = massOf[h]
  const rt = rtOf[h]
  const rt2 = rt * rt
  let sx = 0
  let sy = 0
  for (let i = 0; i < count; i++) {
    if (kind[i] === Kind.Halo) {
      continue
    }
    const dx = size === 0 ? x[i] - xa : wrapDelta(x[i] - xa, size)
    const dy = size === 0 ? y[i] - ya : wrapDelta(y[i] - ya, size)
    const r2 = dx * dx + dy * dy
    const denom = r2 + soft2
    if (denom <= 0) {
      continue
    }
    let m = 1
    if (r2 < rt2) {
      const xr = Math.sqrt(r2) / rt
      if (xr <= 0) {
        continue
      }
      if (xr < 1) {
        const s = xr * TABLE_STEPS
        const j = Math.floor(s)
        m = table[j] + (s - j) * (table[j + 1] - table[j])
      }
    }
    const f = (gm * m) / (denom * Math.sqrt(denom))
    const fx = f * dx
    const fy = f * dy
    ax[i] += fx
    ay[i] += fy
    const k = mass[i] / M
    sx -= k * fx
    sy -= k * fy
  }
  ax[a] = sx
  ay[a] = sy
}

export const haloField: ForceField = {
  id: 'halos.field',
  apply(region: Region): void {
    const records = haloRecords(region)
    if (records.length === 0) {
      return
    }
    const { bodies } = region
    const G = region.config.G
    const soft2 = region.config.softening * region.config.softening
    const size = region.period()?.size ?? 0
    reserve(records.length)
    const table = enclosedTable()
    let live = 0
    for (let h = 0; h < records.length; h++) {
      const rec = records[h]
      const a = bodies.indexOf(rec.anchorId)
      if (a >= 0) {
        bodies.ax[a] = 0
        bodies.ay[a] = 0
      }
      if (a < 0 || !(rec.M > 0)) {
        continue
      }
      anchorOf[live] = a
      anchorX[live] = bodies.x[a]
      anchorY[live] = bodies.y[a]
      gmOf[live] = -G * rec.M
      massOf[live] = rec.M
      rtOf[live] = rec.r_t
      live++
    }
    for (let h = 0; h < live; h++) {
      pullAll(region, h, table, soft2, size)
    }
    const out = new Float64Array(2)
    for (let h = 0; h < records.length; h++) {
      for (let g = h + 1; g < records.length; g++) {
        const A = records[h]
        const B = records[g]
        const ia = bodies.indexOf(A.anchorId)
        const ib = bodies.indexOf(B.anchorId)
        if (ia < 0 || ib < 0 || !(A.M > 0) || !(B.M > 0)) {
          continue
        }
        const dx = size === 0 ? bodies.x[ib] - bodies.x[ia] : wrapDelta(bodies.x[ib] - bodies.x[ia], size)
        const dy = size === 0 ? bodies.y[ib] - bodies.y[ia] : wrapDelta(bodies.y[ib] - bodies.y[ia], size)
        pairForceOnA(out, A.M, A.r_t, B.M, B.r_t, dx, dy, G, soft2)
        bodies.ax[ia] += out[0] / A.M
        bodies.ay[ia] += out[1] / A.M
        bodies.ax[ib] -= out[0] / B.M
        bodies.ay[ib] -= out[1] / B.M
      }
    }
  },
  potential(region: Region): number {
    const records = haloRecords(region)
    const { bodies } = region
    const G = region.config.G
    const size = region.period()?.size ?? 0
    let u = 0
    for (const rec of records) {
      const a = bodies.indexOf(rec.anchorId)
      if (a < 0 || !(rec.M > 0)) {
        continue
      }
      for (let i = 0; i < bodies.count; i++) {
        if (i === a || bodies.kind[i] === Kind.Halo) {
          continue
        }
        const dx = size === 0 ? bodies.x[i] - bodies.x[a] : wrapDelta(bodies.x[i] - bodies.x[a], size)
        const dy = size === 0 ? bodies.y[i] - bodies.y[a] : wrapDelta(bodies.y[i] - bodies.y[a], size)
        const r = Math.hypot(dx, dy)
        if (r > 0) {
          u += bodies.mass[i] * potentialAt(rec.M, rec.r_t, r, G)
        }
      }
    }
    return u
  },
}
