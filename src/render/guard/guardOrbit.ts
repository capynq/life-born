import { hash32 } from '../../sim/rng'
import type { Vec } from '../stations/stationOrbit'
import { FLAT, JITTER, POSTS, SHELLS, STRAY } from './guard.constants'

/* Where warships and wrecks are round their world (LB-143, step 7), in its radii: x to the right, y down, z toward the viewer. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const DEEP = Math.sqrt(1 - FLAT * FLAT)

export interface Course extends Vec {
  /* The bearing it flies at. */
  heading: number
}

function along(turns: number, reach: number, roll: number, back: boolean, out: Course): Course {
  const a = TAU * turns
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  const x = Math.cos(a)
  const y = Math.sin(a) * FLAT
  out.x = reach * (x * c - y * s)
  out.y = reach * (x * s + y * c)
  out.z = reach * Math.sin(a) * DEEP
  const way = back ? -1 : 1
  const dx = -Math.sin(a) * way
  const dy = Math.cos(a) * FLAT * way
  out.heading = Math.atan2(dx * s + dy * c, dx * c - dy * s)
  return out
}

const shellOf = (foe: boolean): (typeof SHELLS)[number] => SHELLS[foe ? 1 : 0]

/* The `k`th ship of the defenders or the attackers of the world `seed`. */
export function shipAt(seed: number, foe: boolean, k: number, clock: number, out: Course): Course {
  const { reach, roll, period } = shellOf(foe)
  const posts = POSTS[foe ? 1 : 0]
  return along(clock / period + hash32(seed, foe ? 12 : 11) * UNIT + posts[k % posts.length], reach, roll, period < 0, out)
}

/* The `k`th of `most` wrecks on the orbit its side flew. */
export function wreckAt(seed: number, foe: boolean, k: number, most: number, clock: number, out: Course): Course {
  const { reach, roll, period } = shellOf(foe)
  const h = hash32(seed, 100 + k)
  const off = ((h & 0xffff) / 0xffff) * 2 - 1
  const place = (k + JITTER * ((h >>> 16) / 0xffff)) / most
  return along(clock / period + hash32(seed, 13) * UNIT + place, reach + STRAY * off, roll + STRAY * off, period < 0, out)
}

/* The farthest up and to the side a craft's middle comes on an orbit. */
export function shellReach(foe: boolean): { up: number; side: number } {
  const { reach, roll } = shellOf(foe)
  const far = reach + STRAY
  const lean = Math.abs(roll) + STRAY
  return { up: far * Math.hypot(Math.sin(lean), FLAT * Math.cos(lean)), side: far }
}
