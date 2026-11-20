import { DEFAULT_TILT, TAU } from './globe'

const VIEW_CT = Math.cos(DEFAULT_TILT)
const VIEW_ST = Math.sin(DEFAULT_TILT)
const POINT_SCRATCH = { lonTurns: 0, latFrac: 0 }

export interface SpriteTable {
  R: number
  half: number
  count: number
  sx: Int32Array
  sy: Int32Array
  u: Float64Array
  v: Float64Array
  z: Float64Array
  disc: Uint8Array
  edge: Float64Array
  lonTurns: Float64Array
  latFrac: Float64Array
}

function surfacePointInto(u: number, v: number, z: number): void {
  const qy = v * VIEW_CT - z * VIEW_ST
  const qz = v * VIEW_ST + z * VIEW_CT
  const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
  POINT_SCRATCH.lonTurns = (Math.atan2(qz, u) + Math.PI) / TAU
  POINT_SCRATCH.latFrac = (Math.PI / 2 - lat) / Math.PI
}

export function tableCount(R: number, half: number): number {
  const size = 2 * half
  const Rr = (R + 1) * (R + 1)
  let count = 0
  for (let py = 0; py < size; py++) {
    const dy = py + 0.5 - half
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - half
      if (dx * dx + dy * dy < Rr) {
        count++
      }
    }
  }
  return count
}

export function makeTable(count: number): SpriteTable {
  return {
    R: 0,
    half: 0,
    count,
    sx: new Int32Array(count),
    sy: new Int32Array(count),
    u: new Float64Array(count),
    v: new Float64Array(count),
    z: new Float64Array(count),
    disc: new Uint8Array(count),
    edge: new Float64Array(count),
    lonTurns: new Float64Array(count),
    latFrac: new Float64Array(count),
  }
}

export function fillTable(table: SpriteTable, R: number, half: number): void {
  const size = 2 * half
  const invR = 1 / R
  const R2 = R * R
  const Rr = (R + 1) * (R + 1)
  table.R = R
  table.half = half
  let e = 0
  for (let py = 0; py < size; py++) {
    const dy = py + 0.5 - half
    for (let px = 0; px < size; px++) {
      const dx = px + 0.5 - half
      const d2 = dx * dx + dy * dy
      if (d2 >= Rr) {
        continue
      }
      const u = dx * invR
      const v = -dy * invR
      table.sx[e] = px
      table.sy[e] = py
      table.u[e] = u
      table.v[e] = v
      if (d2 < R2) {
        const z = Math.sqrt(1 - d2 * invR * invR)
        surfacePointInto(u, v, z)
        table.disc[e] = 1
        table.z[e] = z
        table.edge[e] = R - Math.sqrt(d2)
        table.lonTurns[e] = POINT_SCRATCH.lonTurns
        table.latFrac[e] = POINT_SCRATCH.latFrac
      } else {
        table.disc[e] = 0
      }
      e++
    }
  }
  table.count = e
}

export function buildTable(R: number, half: number): SpriteTable {
  const table = makeTable(tableCount(R, half))
  fillTable(table, R, half)
  return table
}
