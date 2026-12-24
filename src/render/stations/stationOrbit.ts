import { hash32 } from '../../sim/rng'
import { RING_PERIOD, RING_TILT } from '../../surface/homeRing.constants'
import { LIGHT_Z } from '../globeLight'
import { smoothstep } from '../flight'
import { CROSS_FROM, CROSS_FULL, CROSS_RISE, JOINED_AT, ORBIT_PERIOD, ORBIT_REACH, ORBIT_ROLL, PAIR_TURN } from './stations.constants'

/* Where a people's stations are round their world (LB-143), in its radii: x to the right, y down, z toward the viewer. */
export interface Vec {
  x: number
  y: number
  z: number
}

export interface StationOrbit {
  seed: number
  /* The home ring's radius as drawn, in world radii; 0 for a people with none. */
  ring: number
  /* How far its stations have moved from their own orbit onto the ring, 0 to 1. */
  joined: number
  /* Seconds of the clock that carries a free station, and of the globe's own, which turns the ring. */
  clock: number
  time: number
}

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const FLAT = Math.cos(RING_TILT)
const DEEP = Math.sin(RING_TILT)
const own: Vec = { x: 0, y: 0, z: 0 }
const ringed: Vec = { x: 0, y: 0, z: 0 }

/* How far a people's stations have joined a home ring of this share (0 to 1): they come down to it as its first arc is built. */
export const joinedAt = (share: number): number => smoothstep(share / JOINED_AT)

/* The way out at `angle` of an orbit rolled by `roll` in the picture, a unit vector. */
function onOrbit(angle: number, roll: number, out: Vec): Vec {
  const x = Math.cos(angle)
  const y = -Math.sin(angle) * FLAT
  out.x = x * Math.cos(roll) - y * Math.sin(roll)
  out.y = x * Math.sin(roll) + y * Math.cos(roll)
  out.z = Math.sin(angle) * DEEP
  return out
}

/* Sets `own` and `ringed` to where the `k`th station would be were it free and were it on the ring, both `turn` of a round further on. */
function bothAt(o: StationOrbit, k: number, turn: number): void {
  const h = hash32(o.seed, 77)
  const more = k * PAIR_TURN + turn
  onOrbit(TAU * (o.clock / ORBIT_PERIOD + h * UNIT + more), (h & 1) === 0 ? ORBIT_ROLL : -ORBIT_ROLL, own)
  onOrbit(TAU * (o.time / RING_PERIOD + more), 0, ringed)
}

/* The `k`th station's place. On a ring the first is where the ring is built from, its two ends' beginning, and the second half a turn on, where the ring grows to meet it; both turn with the ring. A free one goes on its own rolled orbit, a pair always on opposite sides. On its way onto the ring it is between the two places, and where they are far apart round the world it crosses over a pole, the pair over one each: the two clocks run apart, and any way round the orbit would have to jump as one laps the other. */
export function stationAt(o: StationOrbit, k: number, out: Vec): Vec {
  const { joined } = o
  bothAt(o, k, 0)
  const apart = Math.acos(Math.max(-1, Math.min(1, own.x * ringed.x + own.y * ringed.y + own.z * ringed.z)))
  const over = 4 * joined * (1 - joined) * smoothstep((apart - CROSS_FROM) / (CROSS_FULL - CROSS_FROM)) * ((k & 1) === 0 ? 1 : -1)
  out.x = own.x + joined * (ringed.x - own.x)
  out.y = own.y + joined * (ringed.y - own.y) + over * DEEP
  out.z = own.z + joined * (ringed.z - own.z) + over * FLAT
  const reach = (ORBIT_REACH + joined * (o.ring - ORBIT_REACH)) / Math.hypot(out.x, out.y, out.z)
  out.x *= reach
  out.y *= reach
  out.z *= reach
  return out
}

/* The farthest any station's own middle comes from its world's, in world radii. */
export const orbitReach = (ring: number, joined: number): number => ORBIT_REACH + joined * (ring - ORBIT_REACH)

/* The farthest above or below it. */
export function orbitRise(ring: number, joined: number): number {
  const roll = (1 - joined) * ORBIT_ROLL
  const flat = Math.hypot(Math.sin(roll), FLAT * Math.cos(roll))
  return orbitReach(ring, joined) * (flat + (1 - flat) * Math.min(1, CROSS_RISE * joined * (1 - joined)))
}

/* The way it goes round there: a unit vector on either orbit, shorter between them where the two ways differ. */
export function headingAt(o: StationOrbit, k: number, out: Vec): Vec {
  bothAt(o, k, 0.25)
  out.x = own.x + o.joined * (ringed.x - own.x)
  out.y = own.y + o.joined * (ringed.y - own.y)
  out.z = own.z + o.joined * (ringed.z - own.z)
  return out
}

/* Whether a place stands in its world's shadow, with the star at bearing `light`. */
export function inShadow(at: Vec, light: number): boolean {
  const n = Math.hypot(1, LIGHT_Z)
  const sx = Math.cos(light) / n
  const sy = Math.sin(light) / n
  const sz = LIGHT_Z / n
  const d = at.x * sx + at.y * sy + at.z * sz
  return d < 0 && (at.x - d * sx) ** 2 + (at.y - d * sy) ** 2 + (at.z - d * sz) ** 2 < 1
}
