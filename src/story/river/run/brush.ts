import { MAT_AT } from '../../../render/closer/light/lut'
import { M, WATERS } from '../../../render/closer/mats.constants'
import type { Ground } from '../../land/ground/ground'
import { FORE, WET } from '../../land/ground/ground.constants'
import { isGreen, type Patch } from '../../land/view/groundView'
import { EARTHS } from '../river.constants'
import { dampOf, greenOf, isLand, isSteep } from './bank'
import { cutAt, type Reach } from './cut'
import { recast } from './recast'

const LIGHTS = (1 << MAT_AT) - 1
const STEP = 7

/* What water makes of a ground, written into its own picture a cell at a time. */
export class Brush {
  /* The light on level water. */
  private readonly flat: number
  life: readonly Patch[] = []
  /* The water that was there before. */
  readonly old: Uint8Array

  constructor(readonly g: Ground) {
    this.flat = 2 + Math.min(5, Math.floor(g.sun.z * 6))
    this.old = g.wet.slice()
  }

  /* The sea, or another water that a stream ends in. */
  isSea(o: number): boolean {
    return this.old[o] > 0
  }

  /* What the ground is made of where one sees it, or -1 behind something. */
  matAt(o: number): number {
    const p = this.seen(o)
    return p < 0 ? -1 : this.g.tones[p] >> MAT_AT
  }

  private seen(o: number): number {
    const { g } = this
    const p = o - g.floor[o] * g.w
    return p >= 0 && p < g.cell.length && g.cell[p] === o ? p : -1
  }

  /* A cell of land or water becomes `mat`, all of it that is seen; `level`: it lies flat as water does. */
  put(o: number, mat: number, level = false): void {
    const { g } = this
    for (let p = this.seen(o); p >= 0 && p < g.cell.length && g.cell[p] === o; p += g.w) {
      const was = g.tones[p]
      if (level || isLand(was >> MAT_AT) || WATERS.has(was >> MAT_AT)) {
        const lit = (was & STEP) > 1 ? this.flat : 1
        this.ink(p, (mat << MAT_AT) | (level ? lit : was & LIGHTS))
      }
    }
  }

  /* The next laying of its row puts the waves and the shadows of the clouds over it. */
  private ink(p: number, tone: number): void {
    const { g, life } = this
    g.tones[p] = tone
    const green = life.length > 0 && isGreen(life, g.soon[g.cell[p]], p % g.w, Math.floor(p / g.w))
    g.ink[p] = (green ? g.green : g.bare)[tone]
  }

  /* Running water `d` cells inside its bank. */
  water(o: number, d: number): void {
    const { g } = this
    g.wet[o] = Math.max(g.wet[o], d > 3 ? WET.knee : WET.shallow)
    g.shore[o] = Math.min(255, (g.ebb ?? 0) + Math.max(1, d * 2))
    g.soon[o] = 255
    this.put(o, d > 1.2 ? M.river : M.shallow, true)
  }

  /* Water that stands `level` high over a cell of a hollow: it lies as high in the picture as it stands. */
  pool(o: number, level: number, d: number): void {
    const { g } = this
    g.floor[o] = level
    g.top[o] = Math.max(g.top[o], level)
    const p = o - level * g.w
    if (p >= 0 && g.cell[p] <= o) {
      g.cell[p] = o
      g.tones[p] = (M.river << MAT_AT) | this.flat
    }
    this.water(o, d)
    if (d > 9) {
      this.put(o, M.sea, true)
    }
  }

  private isBuilt(o: number): boolean {
    const { w, hamlets } = this.g
    return hamlets.some(({ huts }) => huts.some((h) => Math.hypot((o % w) - h.col, (Math.floor(o / w) - h.row) / FORE) < h.r + 1))
  }

  /* The bed of running water is cut down; a house on it stays, and what grows on it stands as high as it did. `anew`: its picture is made anew in any case. */
  cut(to: Reach, anew = false): void {
    const { g } = this
    const box = cutAt(g, to, (o, high) => {
      if (!this.isBuilt(o)) {
        g.top[o] = g.top[o] === g.floor[o] ? high : g.top[o]
        g.floor[o] = high
      }
    })
    if (box.changed || anew) {
      recast(g, box, (p, tone) => this.ink(p, tone))
    }
  }

  /* The ground drinks: it grows dark. */
  damp(o: number, d: number): void {
    const { g } = this
    const m = this.matAt(o)
    if (g.wet[o] === 0 && isLand(m)) {
      g.soon[o] = 255
      this.put(o, dampOf(m, o, g.w, d, this.bears(o)))
    }
  }

  /* And then it is green, where life is. */
  green(o: number, d: number): void {
    const { g } = this
    const m = this.matAt(o)
    if (g.wet[o] === 0 && isLand(m) && this.bears(o)) {
      this.put(o, greenOf(m, o, g.w, d))
    }
  }

  bloom(o: number): void {
    const { floor, w, wet } = this.g
    if (wet[o] === 0 && !isSteep(floor, w, o) && EARTHS.has(this.matAt(o)) && this.bears(o)) {
      this.put(o, M.blossom)
    }
  }

  /* Whether life has come so far that water brings it up here. */
  bears(o: number): boolean {
    const { life, g } = this
    return g.bears === true || (life.length > 0 && isGreen(life, 255, o % g.w, Math.floor(o / g.w)))
  }
}
