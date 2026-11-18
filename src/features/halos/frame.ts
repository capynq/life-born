import { HALOS } from '../../config'
import type { Region } from '../../engine/region'
import { haloRecords, HALO_COLUMNS } from './model'

export function haloFrame(region: Region): Float32Array {
  if (!region.installed.includes('halos')) {
    return new Float32Array(0)
  }
  const records = haloRecords(region)
  const rows = Math.min(records.length, HALOS.maxHalos)
  if (rows === 0) {
    return new Float32Array(0)
  }
  const { bodies } = region
  const out = new Float32Array(rows * HALO_COLUMNS)
  for (let k = 0; k < rows; k++) {
    const rec = records[k]
    const a = bodies.indexOf(rec.anchorId)
    const at = k * HALO_COLUMNS
    out[at] = rec.uid
    out[at + 1] = rec.anchorId
    out[at + 2] = a >= 0 ? bodies.x[a] : 0
    out[at + 3] = a >= 0 ? bodies.y[a] : 0
    out[at + 4] = rec.M
    out[at + 5] = rec.r_t
    out[at + 6] = rec.stellarMass
    out[at + 7] = rec.centralHoleId
  }
  return out
}
