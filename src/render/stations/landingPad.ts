import { hash32 } from '../../sim/rng'
import { onDisc, passOver } from '../craftDiscs'
import type { End } from '../craftWay'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { groundAt } from './ferryWay'
import type { Vec } from './stationOrbit'
import { PAD_CROSS_PX, PAD_FACES, PAD_FROM_PX, PAD_GLOW, PAD_WIDE_PX } from './stations.constants'

/* The one landing place of a home with no town in the open (LB-143): a small lit cross that turns with the ground. */

const TAU = 2 * Math.PI
const UNIT = 1 / 4294967296
const at: Vec = { x: 0, y: 0, z: 0 }

export function padOf(seed: number): Vec {
  const lon = hash32(seed, 11) * UNIT * TAU
  const lat = (hash32(seed, 12) * UNIT - 0.5) * 0.9
  return { x: Math.cos(lat) * Math.cos(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.sin(lon) }
}

function light(fb: Framebuffer, x: number, y: number, ink: number, glow: number): number {
  if (onDisc(x, y)) {
    return 0
  }
  fb.set(x, y, ink)
  fb.emit(x, y, ink, glow)
  return 1
}

export function drawPad(fb: Framebuffer, pad: Vec, home: End, disc: number, turns: number): number {
  groundAt(pad, turns, at)
  if (at.z < PAD_FACES || home.r < PAD_FROM_PX) {
    return 0
  }
  passOver(disc)
  const x = Math.floor(home.x + home.r * at.x)
  const y = Math.floor(home.y + home.r * at.y)
  const s = home.r < PAD_WIDE_PX ? 1 : 2
  let n = light(fb, x, y, C.starYellow, PAD_GLOW)
  if (home.r >= PAD_CROSS_PX) {
    n += light(fb, x + s, y, C.starOrange, PAD_GLOW / 2) + light(fb, x - s, y, C.starOrange, PAD_GLOW / 2)
    n += light(fb, x, y + s, C.starOrange, PAD_GLOW / 2) + light(fb, x, y - s, C.starOrange, PAD_GLOW / 2)
  }
  passOver(-1)
  return n
}
