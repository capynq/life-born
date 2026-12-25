import { hash, type RGB } from '../base/math'
import type { Needs, Part, Parts } from '../flight/needs'
import { CRACK, DARK, FOG, GLASS, HOLE, PATCH, SOOT } from './ship.constants'

type Ramp = readonly RGB[]

/* How her body looks now: plates that are gone, plates put on later, cracks and breath on the window. */
export interface Wear {
  /* 0 whole to 1 lost, now and at the worst. */
  gone: Parts
  worst: Parts
  side: 1 | -1
  mist: number
  cough: number
  /* The old ship's lens at her nose. */
  eye: boolean
  /* The gleaming lump at her engine. */
  heart: boolean
}

export const newWear = (): Wear => ({ gone: { engine: 0, fins: 0, window: 0, legs: 0 }, worst: { engine: 0, fins: 0, window: 0, legs: 0 }, side: 1, mist: 0, cough: 1, eye: false, heart: false })

export function readWear(out: Wear, n: Needs): Wear {
  out.gone.engine = 1 - n.parts.engine
  out.gone.fins = 1 - n.parts.fins
  out.gone.window = 1 - n.parts.window
  out.gone.legs = 1 - n.parts.legs
  Object.assign(out.worst, n.worst)
  out.side = n.side
  out.mist = n.mist
  out.cough = n.cough
  out.eye = n.grown.has('eye')
  out.heart = n.grown.has('jump')
  return out
}

/* 0 to 1 for a plate: the lower, the sooner it is lost. */
function plate(u: number, v: number): number {
  const b = Math.floor(v * 7)
  return hash(Math.floor(u * 6 + (b & 1) * 0.5) * 57 + b * 13 + 400, 91)
}

/* Which part a place of her deck belongs to; her plain back belongs to none. */
export const partAt = (u: number, v: number, glass: boolean): Part | null => (glass ? 'window' : Math.abs(v) > 0.4 ? 'fins' : u < -0.2 ? 'engine' : null)

const CRACK_WAYS = [0.5, 2.5, 4.4, 5.6]

/* Three cracks that run out from where the stone hit. */
export function cracked(u: number, v: number, much: number): boolean {
  const a = u - 0.42
  const b = v + 0.03
  const d = Math.hypot(a, b)
  if (much < 0.12 || d > 0.06 + much * 0.3) {
    return false
  }
  if (d < 0.03 * much + 0.012) {
    return true
  }
  for (let k = 0; k < CRACK_WAYS.length && k < 1 + much * 3.5; k++) {
    const c = Math.cos(CRACK_WAYS[k])
    const s = Math.sin(CRACK_WAYS[k])
    if (a * c + b * s > 0 && Math.abs(-a * s + b * c + Math.sin(d * 34 + k) * 0.012) < 0.017) {
      return true
    }
  }
  return false
}

/* The inks of a place of her deck, as worn as that part is. */
export function worn(w: Wear, u: number, v: number, ramp: Ramp): Ramp {
  const part = partAt(u, v, ramp === GLASS)
  if (part === 'window') {
    return cracked(u, v, w.gone.window) ? CRACK : w.mist > 0.05 && hash(Math.floor(u * 22) * 31 + Math.floor(v * 26), 92) < w.mist * 0.92 ? FOG : ramp
  }
  const p = plate(u, v)
  if (part === null) {
    return ramp !== DARK && p < 0.2 ? PATCH : ramp
  }
  if (part === 'fins' && Math.sign(v) !== w.side) {
    return ramp
  }
  if (ramp === DARK) {
    return part === 'engine' && w.gone.engine > 0.8 ? SOOT : ramp
  }
  return p < w.gone[part] * 0.5 ? HOLE : part === 'engine' && p < w.gone.engine * 0.8 ? SOOT : p < w.worst[part] * 0.8 ? PATCH : ramp
}
