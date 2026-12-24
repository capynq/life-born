import { DEFAULT_TILT, TAU } from '../globeLight'
import { smoothstep } from '../flight'
import { CLIMB, RUN_FROM, RUN_IN, VIA_FROM, VIA_FULL, VIA_PULL } from './stations.constants'
import type { Dock } from './stationPen'
import type { Vec } from './stationOrbit'

/* The way between a town and a dock (LB-143): straight up off the ground, over and across as it climbs, and a short straight run into the dock, all in the world's radii and in its picture (x right, y down, z toward the viewer). Both ends move while it is flown, the town with the ground and the dock with its station, and the way ends exactly on each. */

const CT = Math.cos(DEFAULT_TILT)
const ST = Math.sin(DEFAULT_TILT)

/* A place on the map, a unit vector, on the globe turned by `turns`. */
export function groundAt(p: Vec, turns: number, out: Vec): Vec {
  const phi = -turns * TAU - Math.PI
  const cp = Math.cos(phi)
  const sp = Math.sin(phi)
  const x = p.x * cp - p.z * sp
  const z = p.x * sp + p.z * cp
  const { y } = p
  out.x = x
  out.y = -(y * CT + z * ST)
  out.z = -y * ST + z * CT
  return out
}

/* Sets `at` to the way out at the share `s` of a way, not yet of length 1, and returns its length: near 0 the way has no side to go round by and would turn at once. */
export function wayOut(g: Vec, d: Vec, via: Vec, s: number, at: Vec): number {
  const far = Math.hypot(d.x, d.y, d.z)
  const over = smoothstep(s)
  const back = 1 - over
  const bend = 4 * over * back * VIA_PULL * smoothstep((angleTo(g, d) - VIA_FROM) / (VIA_FULL - VIA_FROM))
  at.x = back * g.x + (over * d.x) / far + bend * via.x
  at.y = back * g.y + (over * d.y) / far + bend * via.y
  at.z = back * g.z + (over * d.z) / far + bend * via.z
  return Math.max(1e-6, Math.hypot(at.x, at.y, at.z))
}

/* The share `s` of the way from the ground `g` (a unit vector) to the dock's mouth `d`, whose way out is (dx, dy). Where the two are far apart round the world the way bends through `via`, a direction across the dock's own, so it never has two shortest ways to choose from. */
export function wayAt(g: Vec, d: Vec, via: Vec, out: Pick<Dock, 'dx' | 'dy'>, s: number, at: Vec): Vec {
  const climbed = 1 - (1 - Math.min(1, s / CLIMB)) ** 2
  const rho = (1 + (Math.hypot(d.x, d.y, d.z) - 1) * climbed) / wayOut(g, d, via, s, at)
  const left = (1 - s) / (1 - RUN_FROM)
  const run = RUN_IN * smoothstep(2 * (1 - left)) * Math.min(1, 2 * left)
  at.x = rho * at.x + run * out.dx
  at.y = rho * at.y + run * out.dy
  at.z *= rho
  return at
}

export function angleTo(g: Vec, d: Vec): number {
  return Math.acos(Math.max(-1, Math.min(1, (g.x * d.x + g.y * d.y + g.z * d.z) / Math.hypot(d.x, d.y, d.z))))
}
