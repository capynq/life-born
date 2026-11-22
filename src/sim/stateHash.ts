import type { Bodies, ColumnArray } from './bodies'

const COLUMNS = ['id', 'kind', 'flags', 'seed', 'x', 'y', 'vx', 'vy', 'ax', 'ay', 'mass', 'radius', 'age', 'water', 'tilt', 'spin'] as const
const FNV_PRIME = 0x01000193
const LANE_SEEDS = [0x811c9dc5, 0x2545f491] as const

function fold(hash: number, bytes: Uint8Array): number {
  let h = hash
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, FNV_PRIME)
  }
  return h >>> 0
}

function hashColumns(count: number, columns: readonly ColumnArray[]): string {
  const lanes = LANE_SEEDS.map((seed) => {
    let h = fold(seed, new Uint8Array(new Uint32Array([count]).buffer))
    for (const column of columns) {
      h = fold(h, new Uint8Array(column.buffer, column.byteOffset, count * column.BYTES_PER_ELEMENT))
    }
    return h
  })
  return lanes.map((lane) => lane.toString(16).padStart(8, '0')).join('')
}

export function bodyStateHash(bodies: Bodies): string {
  return hashColumns(
    bodies.count,
    COLUMNS.map((name) => bodies[name]),
  )
}

/* Every saved column, in name order: the guard for a save and resume that must come back bit for bit. bodyStateHash stays on its sixteen columns because the goldens pin it. */
export function fullStateHash(bodies: Bodies): string {
  const { arrays } = bodies.exportState()
  return hashColumns(
    bodies.count,
    Object.keys(arrays)
      .sort()
      .map((name) => arrays[name]),
  )
}
