import type { Plate } from '../bake/plate'
import { FORE } from '../land/field'
import { CREASE_AT, MAT_AT, TONES } from '../light/lut'

const UNDER = (1 << CREASE_AT) - 1

/* Paints single pixels of what moves into a town's finished picture: hidden behind what stands nearer, in the light of the ground they are on, in the clouds' shadow with it. */
export class Brush {
  private plate: Plate | null = null
  private out: Uint32Array = new Uint32Array(0)

  begin(plate: Plate, out: Uint32Array): void {
    this.plate = plate
    this.out = out
  }

  /* One pixel over the spot (x, y) of the ground, `z` pixels up. */
  dot(x: number, y: number, z: number, mat: number, dx = 0): void {
    const { plate, out } = this
    if (plate === null) {
      return
    }
    const { w, h, ox, oy } = plate.frame
    const i = Math.round(x) + ox + dx
    const foot = Math.round(y * FORE) + oy
    const j = foot - Math.round(z)
    if (i < 0 || i >= w || j < 0 || j >= h) {
      return
    }
    const o = j * w + i
    if (plate.rows[o] > foot + 1) {
      return
    }
    const tone = plate.tones[o]
    out[o] = plate.lut[(mat << MAT_AT) + (tone & UNDER) + (out[o] === plate.lut[tone] ? 0 : TONES)]
  }

  /* The same in a colour of its own, as it is given. */
  ink(x: number, y: number, z: number, rgba: number, dx = 0): void {
    const { plate, out } = this
    if (plate === null) {
      return
    }
    const { w, h, ox, oy } = plate.frame
    const i = Math.round(x) + ox + dx
    const foot = Math.round(y * FORE) + oy
    const j = foot - Math.round(z)
    if (i >= 0 && i < w && j >= 0 && j < h && plate.rows[j * w + i] <= foot + 1) {
      out[j * w + i] = rgba
    }
  }

  /* The same as a thin veil: half of what lies behind shines through, or three quarters. */
  veil(i: number, j: number, mat: number, thin: boolean): void {
    const { plate, out } = this
    if (plate === null || i < 0 || j < 0 || i >= plate.frame.w || j >= plate.frame.h) {
      return
    }
    const o = j * plate.frame.w + i
    const over = plate.lut[(mat << MAT_AT) + 5]
    const half = (((out[o] & 0xfefefe) >>> 1) + ((over & 0xfefefe) >>> 1)) >>> 0
    out[o] = ((thin ? ((out[o] & 0xfefefe) >>> 1) + ((half & 0xfefefe) >>> 1) : half) | 0xff000000) >>> 0
  }

  /* What the picture shows at a spot of the ground. */
  matAt(x: number, y: number): number {
    const { plate } = this
    if (plate === null) {
      return -1
    }
    const { w, h, ox, oy } = plate.frame
    const [i, j] = [Math.round(x) + ox, Math.round(y * FORE) + oy]
    return i < 0 || i >= w || j < 0 || j >= h ? -1 : plate.tones[j * w + i] >> MAT_AT
  }
}
