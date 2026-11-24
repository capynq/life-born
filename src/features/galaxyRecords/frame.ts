import type { Region } from '../../engine/region'
import { galaxyRecords, GALAXY_RECORDS_ID } from './model'

export const GALAXY_COLUMNS = 8

export interface GalaxyRow {
  key: number
  stars: number
  remnants: number
  holes: number
  stellarMass: number
  peakStars: number
  establishedAt: number
  bigAt: number
}

export function galaxyFrame(region: Region): Float32Array {
  if (!region.installed.includes(GALAXY_RECORDS_ID)) {
    return new Float32Array(0)
  }
  const records = galaxyRecords(region)
  const out = new Float32Array(records.length * GALAXY_COLUMNS)
  records.forEach((rec, k) => {
    const at = k * GALAXY_COLUMNS
    out[at] = rec.key
    out[at + 1] = rec.stars
    out[at + 2] = rec.remnants
    out[at + 3] = rec.holes
    out[at + 4] = rec.stellarMass
    out[at + 5] = rec.peakStars
    out[at + 6] = rec.establishedAt
    out[at + 7] = rec.bigAt
  })
  return out
}

export function galaxyRowsOf(rows: ArrayLike<number> | undefined): GalaxyRow[] {
  if (rows === undefined) {
    return []
  }
  const out: GalaxyRow[] = []
  for (let k = 0; k + GALAXY_COLUMNS <= rows.length; k += GALAXY_COLUMNS) {
    out.push({
      key: rows[k],
      stars: rows[k + 1],
      remnants: rows[k + 2],
      holes: rows[k + 3],
      stellarMass: rows[k + 4],
      peakStars: rows[k + 5],
      establishedAt: rows[k + 6],
      bigAt: rows[k + 7],
    })
  }
  return out
}
