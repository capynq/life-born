import { AXIS_TILT, DEPTHS, MAP_H, MAP_W, TABLE_LINES, TABLE_N, TABLE_PAST } from './closeStar.constants'

/* Which point of a surface map each point of a ball's face shows, and how deep it stands, for a ball of any radius: one table for every star, so a star that grows on screen builds nothing. The depth sits above the map's address in one number. */

const TAU = 2 * Math.PI
export const DEPTH_SHIFT = Math.log2(MAP_W * MAP_H)

const table = new Int32Array(TABLE_N * TABLE_N)
let lines = 0

export interface FacePoint {
  lat: number
  lon: number
  depth: number
}

/* The point of the sphere behind (x, y) of its face, both in radii. */
export function facePoint(x: number, y: number, out: FacePoint): FacePoint {
  const far = Math.max(1, Math.hypot(x, y))
  const fx = x / far
  const fy = y / far
  const z = Math.sqrt(Math.max(0, 1 - fx * fx - fy * fy))
  const up = fy * Math.cos(AXIS_TILT) + z * Math.sin(AXIS_TILT)
  const toward = -fy * Math.sin(AXIS_TILT) + z * Math.cos(AXIS_TILT)
  out.lat = Math.asin(Math.max(-1, Math.min(1, -up)))
  out.lon = Math.atan2(fx, toward)
  out.depth = z
  return out
}

/* Builds a few of its lines; true once it is whole. */
export function stepBallTable(count = TABLE_LINES): boolean {
  const p: FacePoint = { lat: 0, lon: 0, depth: 0 }
  for (const to = Math.min(TABLE_N, lines + count); lines < to; lines++) {
    const y = ((lines + 0.5) / TABLE_N) * 2 - 1
    for (let i = 0; i < TABLE_N; i++) {
      const x = ((i + 0.5) / TABLE_N) * 2 - 1
      if (x * x + y * y > TABLE_PAST * TABLE_PAST) {
        continue
      }
      facePoint(x, y, p)
      const row = Math.min(MAP_H - 1, Math.floor((p.lat / Math.PI + 0.5) * MAP_H))
      const column = Math.floor((p.lon / TAU) * MAP_W) & (MAP_W - 1)
      table[lines * TABLE_N + i] = (Math.min(DEPTHS - 1, Math.floor(p.depth * DEPTHS)) << DEPTH_SHIFT) | (row * MAP_W + column)
    }
  }
  return lines >= TABLE_N
}

export function ballTable(): Int32Array {
  while (!stepBallTable(TABLE_N)) {
    continue
  }
  return table
}
