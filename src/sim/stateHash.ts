import type { Bodies } from './bodies'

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

export function bodyStateHash(bodies: Bodies): string {
  const lanes = LANE_SEEDS.map((seed) => {
    let h = fold(seed, new Uint8Array(new Uint32Array([bodies.count]).buffer))
    for (const name of COLUMNS) {
      const column = bodies[name]
      const bytes = new Uint8Array(column.buffer, column.byteOffset, bodies.count * column.BYTES_PER_ELEMENT)
      h = fold(h, bytes)
    }
    return h
  })
  return lanes.map((lane) => lane.toString(16).padStart(8, '0')).join('')
}
