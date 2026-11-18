import type { Region } from '../../engine/region'
import type { ForceField } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { haloRecords, pairForceOnA, potentialAt, pullFactor } from './model'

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
    const anchors = records.map((rec) => bodies.indexOf(rec.anchorId))
    for (const a of anchors) {
      if (a >= 0) {
        bodies.ax[a] = 0
        bodies.ay[a] = 0
      }
    }
    for (let h = 0; h < records.length; h++) {
      const rec = records[h]
      const a = anchors[h]
      if (a < 0 || !(rec.M > 0)) {
        continue
      }
      const xa = bodies.x[a]
      const ya = bodies.y[a]
      for (let i = 0; i < bodies.count; i++) {
        if (i === a || bodies.kind[i] === Kind.Halo) {
          continue
        }
        const dx = bodies.x[i] - xa
        const dy = bodies.y[i] - ya
        const f = pullFactor(rec.M, rec.r_t, dx * dx + dy * dy, G, soft2)
        if (f === 0) {
          continue
        }
        const fx = f * dx
        const fy = f * dy
        bodies.ax[i] += fx
        bodies.ay[i] += fy
        const k = bodies.mass[i] / rec.M
        bodies.ax[a] -= k * fx
        bodies.ay[a] -= k * fy
      }
    }
    const out = new Float64Array(2)
    for (let h = 0; h < records.length; h++) {
      for (let g = h + 1; g < records.length; g++) {
        const A = records[h]
        const B = records[g]
        const ia = anchors[h]
        const ib = anchors[g]
        if (ia < 0 || ib < 0 || !(A.M > 0) || !(B.M > 0)) {
          continue
        }
        pairForceOnA(out, A.M, A.r_t, B.M, B.r_t, bodies.x[ib] - bodies.x[ia], bodies.y[ib] - bodies.y[ia], G, soft2)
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
        const r = Math.hypot(bodies.x[i] - bodies.x[a], bodies.y[i] - bodies.y[a])
        if (r > 0) {
          u += bodies.mass[i] * potentialAt(rec.M, rec.r_t, r, G)
        }
      }
    }
    return u
  },
}
