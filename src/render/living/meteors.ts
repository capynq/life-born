import { hash32 } from '../../sim/rng'
import { TAU, unit } from '../relief/groundGrid'
import { METEOR, METEOR_INKS, SALT } from './living.constants'
import { facePixel, type LivingFrame } from './livingFrame'

/* A falling star over the half of the globe in view: where it begins and ends, in shares of the radius, and how far it has come. */
export interface Meteor {
  u: number
  v: number
  du: number
  dv: number
  come: number
}

/* The one that falls just now, if any: at most one in a span, at a moment, a place and a way of its own. */
export function meteorAt(seed: number, seconds: number, everyS: number): Meteor | null {
  const slot = Math.floor(seconds / everyS)
  const key = hash32(seed ^ SALT.meteor, slot)
  const age = seconds - (slot + unit(key, 1) * 0.9) * everyS
  if (age < 0 || age >= METEOR.lastS) {
    return null
  }
  const out = Math.sqrt(unit(key, 2)) * METEOR.within
  const at = unit(key, 3) * TAU
  const way = unit(key, 4) * TAU
  const long = METEOR.long + METEOR.longer * unit(key, 5)
  return { u: out * Math.cos(at), v: out * Math.sin(at), du: Math.cos(way) * long, dv: Math.sin(way) * long, come: age / METEOR.lastS }
}

/* Whether any of its way lies over the night side. */
export function meteorShows({ s }: LivingFrame, m: Meteor): boolean {
  return [0, 0.5, 1].some((t) => {
    const u = m.u + m.du * t
    const v = m.v + m.dv * t
    const z2 = 1 - u * u - v * v
    return z2 > 0 && u * s.lx + v * s.ly + Math.sqrt(z2) * s.lz <= METEOR.night
  })
}

/* A thin short streak by night, faint from its head back: no flash and no mark on the ground, so it is never taken for a true hit. */
export function drawMeteor(f: LivingFrame, m: Meteor): void {
  const { R, lx, ly, lz } = f.s
  const length = Math.hypot(m.du, m.dv) * R
  const steps = Math.ceil(length * METEOR.tail)
  for (let k = 0; k < steps; k++) {
    const t = m.come - (k / length)
    const u = m.u + m.du * t
    const v = m.v + m.dv * t
    const z2 = 1 - u * u - v * v
    if (t < 0 || z2 <= 0 || u * lx + v * ly + Math.sqrt(z2) * lz > METEOR.night) {
      continue
    }
    const o = facePixel(f, Math.floor(f.half + u * R), Math.floor(f.halfY - v * R), u, v, Math.sqrt(z2))
    if (o >= 0) {
      f.fb.pixels[o] = METEOR_INKS[Math.min(METEOR_INKS.length - 1, Math.floor((k / steps + (m.come > 0.7 ? 0.3 : 0)) * METEOR_INKS.length))]
    }
  }
}
