import { hash32 } from '../sim/rng'
import { MAP_INK } from './civInk'
import type { Framebuffer } from './framebuffer'
import type { PlateLook } from './plateShell'
import { DEBRIS_DRIFT, DEBRIS_FLAT, DEBRIS_INKS, DEBRIS_MAX, DEBRIS_PER_R, DEBRIS_REACH, DEBRIS_SIZE, PLATE_TURN, SHARD_APOTHEM, SHARD_BREAK, SHARD_FROM_PX, SHARD_TILT } from './plates.constants'

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296

const sideX = new Float64Array(6)
const sideY = new Float64Array(6)
const sideAt = new Float64Array(6)

/* One torn plate of half-width `half`: a turned, tilted hexagon with one side broken in. */
function drawShard(fb: Framebuffer, cx: number, cy: number, half: number, h: number, ink: number): number {
  const turn = hash32(h, 3) * UNIT * TAU
  const tilt = 1 / (SHARD_TILT[0] + (SHARD_TILT[1] - SHARD_TILT[0]) * hash32(h, 4) * UNIT)
  const broken = hash32(h, 5) % 6
  for (let side = 0; side < 6; side++) {
    const a = turn + (side * TAU) / 6
    sideX[side] = Math.cos(a)
    sideY[side] = Math.sin(a) * tilt
    sideAt[side] = half * SHARD_APOTHEM * (side === broken ? SHARD_BREAK : 1)
  }
  let n = 0
  for (let y = Math.floor(cy - half); y <= cy + half; y++) {
    for (let x = Math.floor(cx - half); x <= cx + half; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      let room = Number.POSITIVE_INFINITY
      for (let side = 0; side < 6; side++) {
        room = Math.min(room, sideAt[side] - dx * sideX[side] - dy * sideY[side])
      }
      if (room > 0) {
        fb.set(x, y, room > 1 ? ink : dx + dy < 0 ? MAP_INK.endedEdge : DEBRIS_INKS[0])
        n++
      }
    }
  }
  return n
}

/* A derelict's torn-off plates, adrift just outside the shell: each a chipped speck with one lit corner, and from SHARD_FROM_PX across a broken hexagon with a lit upper rim, its place fixed by the star's id and the clock. Returns the pixels written. */
export function drawDebris(fb: Framebuffer, cx: number, cy: number, R: number, look: Pick<PlateLook, 'seed' | 'spin'>, dim16: number): number {
  const count = Math.min(DEBRIS_MAX, Math.round(R * DEBRIS_PER_R))
  const salt = hash32(look.seed, 0xd1)
  let n = 0
  for (let k = 0; k < count; k++) {
    const h = hash32(salt, k)
    if ((h & 15) >= dim16) {
      continue
    }
    const angle = h * UNIT * TAU + look.spin * PLATE_TURN * DEBRIS_DRIFT
    const far = (hash32(h, 1) * UNIT) ** 1.6
    const r = R * (DEBRIS_REACH[0] + (DEBRIS_REACH[1] - DEBRIS_REACH[0]) * far)
    const size = Math.max(1, R * (DEBRIS_SIZE[0] + (DEBRIS_SIZE[1] - DEBRIS_SIZE[0]) * hash32(h, 2) * UNIT))
    const x = Math.round(cx + r * Math.cos(angle))
    const y = Math.round(cy + r * Math.sin(angle) * DEBRIS_FLAT)
    const ink = DEBRIS_INKS[k % DEBRIS_INKS.length]
    if (size >= SHARD_FROM_PX) {
      n += drawShard(fb, x + size / 2, y + size / 2, size / 2, h, ink)
      continue
    }
    for (let q = 0; q < size; q++) {
      for (let p = 0; p < size && p + q < size * 1.3; p++) {
        fb.set(x + p, y + q, p + q === 0 ? MAP_INK.endedEdge : ink)
        n++
      }
    }
  }
  return n
}
