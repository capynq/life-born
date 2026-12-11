import { CIV_LIGHT_COLUMNS } from '../../src/features/civs/frame'

/* A civLights table from hand-written rows: a row shorter than the frame's width is padded with zeros (no trade flow on its links). */
export function lightTable(rows: readonly (readonly number[])[]): Float64Array {
  const out = new Float64Array(rows.length * CIV_LIGHT_COLUMNS)
  rows.forEach((row, i) => out.set(row, i * CIV_LIGHT_COLUMNS))
  return out
}
