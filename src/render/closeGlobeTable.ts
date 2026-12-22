import { DEFAULT_TILT, TAU } from './globeLight'

export const VIEW_CT = Math.cos(DEFAULT_TILT)
export const VIEW_ST = Math.sin(DEFAULT_TILT)
const POLE_COS = 0.05
const POINT_SCRATCH = { lonTurns: 0, latFrac: 0, invCos: 0 }

export interface SpriteTable {
  R: number
  half: number
  /* The centre's place down the sprite, when it differs from the one across. */
  halfY: number
  /* The axis' lean toward the viewer it was made for. */
  tilt: number
  count: number
  sx: Int32Array
  sy: Int32Array
  u: Float64Array
  v: Float64Array
  z: Float32Array
  disc: Uint8Array
  edge: Float32Array
  lonTurns: Float64Array
  latFrac: Float64Array
  /* One over the cosine of the latitude, held short of the poles: what turns a slope east or north into a lean (LB-134). */
  invCos: Float32Array
}

function surfacePointInto(u: number, v: number, z: number, ct: number, st: number): void {
  const qy = v * ct - z * st
  const qz = v * st + z * ct
  const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
  POINT_SCRATCH.lonTurns = (Math.atan2(qz, u) + Math.PI) / TAU
  POINT_SCRATCH.latFrac = (Math.PI / 2 - lat) / Math.PI
  POINT_SCRATCH.invCos = 1 / Math.max(POLE_COS, Math.sqrt(Math.max(0, 1 - qy * qy)))
}

/* `half` and `halfY` are where the centre sits across and down the sprite; a centre between pixels makes the sprite one wider. */
export function tableCount(R: number, half: number, halfY = half): number {
  const wide = Math.ceil(2 * half)
  const tall = Math.ceil(2 * halfY)
  const Rr = (R + 1) * (R + 1)
  let count = 0
  for (let py = 0; py < tall; py++) {
    const dy = py + 0.5 - halfY
    for (let px = 0; px < wide; px++) {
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
    halfY: 0,
    tilt: DEFAULT_TILT,
    count,
    sx: new Int32Array(count),
    sy: new Int32Array(count),
    u: new Float64Array(count),
    v: new Float64Array(count),
    z: new Float32Array(count),
    disc: new Uint8Array(count),
    edge: new Float32Array(count),
    lonTurns: new Float64Array(count),
    latFrac: new Float64Array(count),
    invCos: new Float32Array(count),
  }
}

export function fillTable(table: SpriteTable, R: number, half: number, tilt = DEFAULT_TILT, halfY = half): void {
  const ct = Math.cos(tilt)
  const st = Math.sin(tilt)
  const wide = Math.ceil(2 * half)
  const tall = Math.ceil(2 * halfY)
  const invR = 1 / R
  const R2 = R * R
  const Rr = (R + 1) * (R + 1)
  table.R = R
  table.half = half
  table.halfY = halfY
  table.tilt = tilt
  let e = 0
  for (let py = 0; py < tall; py++) {
    const dy = py + 0.5 - halfY
    const from = e
    let mirror = -1
    for (let px = 0; px < wide; px++) {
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
        table.disc[e] = 1
        table.z[e] = z
        table.edge[e] = R - Math.sqrt(d2)
        if (dx > 0 && mirror < 0) {
          mirror = e - 1
        }
        /* The right half of a row is the left half seen in a mirror: the same latitude, the longitude turned about the middle. */
        const twin = dx > 0 ? mirror-- : -1
        if (twin >= from && table.u[twin] === -u) {
          const turns = 1.5 - table.lonTurns[twin]
          table.lonTurns[e] = turns >= 1 ? turns - 1 : turns
          table.latFrac[e] = table.latFrac[twin]
          table.invCos[e] = table.invCos[twin]
        } else {
          surfacePointInto(u, v, z, ct, st)
          table.lonTurns[e] = POINT_SCRATCH.lonTurns
          table.latFrac[e] = POINT_SCRATCH.latFrac
          table.invCos[e] = POINT_SCRATCH.invCos
        }
      } else {
        table.disc[e] = 0
      }
      e++
    }
  }
  table.count = e
}

export function buildTable(R: number, half: number, tilt = DEFAULT_TILT, halfY = half): SpriteTable {
  const table = makeTable(tableCount(R, half, halfY))
  fillTable(table, R, half, tilt, halfY)
  return table
}
