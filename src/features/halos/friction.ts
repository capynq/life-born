import { HALOS } from '../../config'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { nearestOffset } from './mergeA'
import { frictionKick, frictionRate, haloRecords, type HaloRecord } from './model'

const kick = new Float64Array(2)

function heavierHost(p: HaloRecord, q: HaloRecord): [HaloRecord, HaloRecord] {
  return q.M > p.M || (q.M === p.M && q.uid < p.uid) ? [q, p] : [p, q]
}

export const frictionSystem: System = {
  id: 'halos.friction',
  phase: 'post',
  order: 5,
  rateHz: 10,
  update(region: Region, dt: number): void {
    const records = haloRecords(region)
    if (records.length < 2) {
      return
    }
    const { bodies } = region
    const G = region.config.G
    for (let p = 0; p < records.length; p++) {
      for (let q = p + 1; q < records.length; q++) {
        const [host, sat] = heavierHost(records[p], records[q])
        if (!(sat.M > 0) || !(host.M > 0)) {
          continue
        }
        const ih = bodies.indexOf(host.anchorId)
        const is = bodies.indexOf(sat.anchorId)
        if (ih < 0 || is < 0) {
          continue
        }
        const offset = nearestOffset(region, host, sat)
        const d = Math.hypot(offset.dx, offset.dy)
        if (!(d < host.r_t)) {
          continue
        }
        const vrx = bodies.vx[is] - bodies.vx[ih]
        const vry = bodies.vy[is] - bodies.vy[ih]
        const rate = frictionRate(HALOS.friction, sat.M, host.M, host.r_t, d, vrx * vrx + vry * vry, G)
        if (!(rate > 0)) {
          continue
        }
        frictionKick(kick, vrx, vry, rate, dt)
        bodies.vx[is] += kick[0]
        bodies.vy[is] += kick[1]
        const share = sat.M / host.M
        bodies.vx[ih] -= share * kick[0]
        bodies.vy[ih] -= share * kick[1]
      }
    }
  },
}
