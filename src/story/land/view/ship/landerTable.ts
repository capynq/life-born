import type { RGB } from '../../../base/math'
import { deck, hit } from '../../../paint/shipDeck'
import { DARK, GLASS } from '../../../paint/ship.constants'
import { RISE, TABLE } from './lander.constants'

const { along, across } = TABLE

/* What of her stands at each place of a table: how high, which way it leans, its inks; `up` below 0 is nothing. `scale` times as many places as she needs from afar; it is filled row by row. */
export class LanderTable {
  readonly wide: number
  readonly high: number
  readonly up: Float32Array
  readonly nu: Float32Array
  readonly nv: Float32Array
  readonly nz: Float32Array
  readonly inks: (readonly RGB[])[]
  private filled = 0

  constructor(readonly scale: number) {
    this.wide = TABLE.u * scale
    this.high = TABLE.v * scale
    const all = this.wide * this.high
    this.up = new Float32Array(all).fill(-1)
    this.nu = new Float32Array(all)
    this.nv = new Float32Array(all)
    this.nz = new Float32Array(all)
    this.inks = new Array<readonly RGB[]>(all).fill(DARK)
  }

  uOf(a: number): number {
    return (((a + 0.5) / this.wide) * 2 - 1) * along
  }

  vOf(b: number): number {
    return (((b + 0.5) / this.high) * 2 - 1) * across
  }

  /* The place of the table under one of her own, or -1. */
  placeAt(u: number, v: number): number {
    const a = Math.floor((u / along + 1) * 0.5 * this.wide)
    const b = Math.floor((v / across + 1) * 0.5 * this.high)
    return a < 0 || b < 0 || a >= this.wide || b >= this.high ? -1 : b * this.wide + a
  }

  /* So many rows more; true once all are there. */
  fill(rows: number): boolean {
    const to = Math.min(this.high, this.filled + rows)
    for (let b = this.filled; b < to; b++) {
      const v = this.vOf(b)
      for (let a = 0; a < this.wide; a++) {
        const u = this.uOf(a)
        if (deck(u, v)) {
          const o = b * this.wide + a
          this.up[o] = rise(u, v)
          this.nu[o] = hit.nu
          this.nv[o] = hit.nv
          this.nz[o] = hit.nz
          this.inks[o] = hit.ramp
        }
      }
    }
    this.filled = to
    return to === this.high
  }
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

/* Her body as she is seen from afar. */
export const coarse = new LanderTable(1)
coarse.fill(Infinity)
