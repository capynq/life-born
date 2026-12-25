import type { RGB } from '../../../base/math'
import { deck, hit } from '../../../paint/shipDeck'
import { DARK, GLASS } from '../../../paint/ship.constants'
import { RISE, TABLE } from './lander.constants'

const { u: TU, v: TV, along, across } = TABLE

/* What of her stands at each place of the table: how high, which way it leans, its inks; `up` below 0 is nothing. */
export const up = new Float32Array(TU * TV).fill(-1)
export const nu = new Float32Array(TU * TV)
export const nv = new Float32Array(TU * TV)
export const nz = new Float32Array(TU * TV)
export const inks: (readonly RGB[])[] = new Array<readonly RGB[]>(TU * TV).fill(DARK)

export const uOf = (a: number): number => (((a + 0.5) / TU) * 2 - 1) * along
export const vOf = (b: number): number => (((b + 0.5) / TV) * 2 - 1) * across

/* The place of the table under one of her own, or -1. */
export function placeAt(u: number, v: number): number {
  const a = Math.floor((u / along + 1) * 0.5 * TU)
  const b = Math.floor((v / across + 1) * 0.5 * TV)
  return a < 0 || b < 0 || a >= TU || b >= TV ? -1 : b * TU + a
}

/* Her deck knows how each place leans; how high it stands follows from that and from what it is. */
function rise(u: number, v: number): number {
  if (hit.ramp === GLASS) {
    return (hit.nz - RISE.lean) * RISE.glass
  }
  if (Math.abs(v) > 0.47) {
    return Math.max(0.02, hit.nz - RISE.lean) * RISE.pod
  }
  const strut = hit.ramp === DARK && hit.nu === 0 && hit.nv === 0.2
  if (strut || (hit.nu === 0.1 && hit.nv === -0.25)) {
    return strut ? RISE.strut : RISE.wing
  }
  return Math.max(0.02, hit.nz - RISE.back) * (u < -0.74 ? 0.9 : 1)
}

for (let b = 0; b < TV; b++) {
  for (let a = 0; a < TU; a++) {
    const u = uOf(a)
    const v = vOf(b)
    if (deck(u, v)) {
      const o = b * TU + a
      up[o] = rise(u, v)
      nu[o] = hit.nu
      nv[o] = hit.nv
      nz[o] = hit.nz
      inks[o] = hit.ramp
    }
  }
}
