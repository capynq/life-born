import type { RGB } from '../base/math'
import { DARK, GLASS, POD, RUST, SHELL } from './ship.constants'

type Ramp = readonly RGB[]

/* What `deck` found at the last place it was asked for: the inks and the way the surface leans. */
export interface Hit {
  ramp: Ramp
  nu: number
  nv: number
  nz: number
}

export const hit: Hit = { ramp: SHELL, nu: 0, nv: 0, nz: 1 }

function put(ramp: Ramp, nu: number, nv: number, nz: number): true {
  hit.ramp = ramp
  hit.nu = nu
  hit.nv = nv
  hit.nz = nz
  return true
}

/* A rounded body at a centre with two half-widths. */
function egg(a: number, b: number, ramp: Ramp): boolean {
  const d = a * a + b * b
  return d <= 1 && put(ramp, a * 0.8, b, Math.sqrt(1 - d) + 0.12)
}

function hull(u: number, v: number): boolean {
  const w = u > 0.98 || u < -0.86 ? 0 : 0.4 * Math.pow(1 - Math.pow(Math.abs((u - 0.02) / (u > 0.02 ? 0.97 : 0.9)), 2.3), 0.62)
  if (Math.abs(v) >= w) {
    return false
  }
  const b = v / w
  const seam = Math.abs(u + 0.5) < 0.045 || (Math.abs(u - 0.02) < 0.03 && v > 0.02) || u < -0.74
  const mended = u > -0.42 && u < 0.02 && v > 0.06
  return put(seam ? DARK : mended ? RUST : SHELL, u > 0.4 ? (u - 0.4) * 1.1 : u < -0.6 ? (u + 0.6) * 1.6 : 0, b * 0.95, Math.sqrt(Math.max(0, 1 - b * b)) + 0.1)
}

/* What of her stands at a place of her deck; u runs to the nose, v to her right side. One side was mended with what was at hand. */
export function deck(u: number, v: number): boolean {
  if (egg((u - 0.36) / 0.25, v / 0.19, GLASS) || hull(u, v)) {
    return true
  }
  const pod = v < 0 ? egg((u + 0.36) / 0.42, (v + 0.62) / 0.145, POD) : egg((u + 0.42) / 0.34, (v - 0.62) / 0.145, RUST)
  if (pod) {
    if (u < -0.66) {
      hit.ramp = DARK
    }
    return true
  }
  /* Wings to the pods; the right one is only a strut. */
  if (v < 0 && v > -0.6 && u < 0.1 + v * 0.62 && u > -0.52 + v * 0.14) {
    return put(POD, 0.1, -0.25, 0.75)
  }
  return v > 0 && v < 0.6 && (Math.abs(u + 0.3) < 0.06 || Math.abs(u + 0.55) < 0.045) && put(DARK, 0, 0.2, 0.9)
}
