import { bayer, packed, type RGB } from '../../base/math'
import { LIGHT } from './look.constants'

/* A piece of the station's own measure. */
export interface Frame { left: number; top: number; w: number; h: number }

/* The bearing of the far light in the picture, and how much of the dark one sees at a place. */
export interface Baked {
  sunny: number
  dark(x: number, y: number): number
  sun?: { x: number; y: number }
}

/* So many rows are lit in one step. */
const ROWS = 25

const stepped = (v: number, grain: number): number => Math.floor(Math.max(0, v) * LIGHT.steps + grain) / LIGHT.steps
const litBy = (k: 0 | 1 | 2, ink: number, a: number, b: number, deep: number): number => Math.min(255, (ink / 255) * (LIGHT.sun.c[k] * a + LIGHT.back.c[k] * b + LIGHT.dark[k] * deep))

/* A picture that is still to be lit: of each cell its colour and the way it leans. */
export class Plate {
  /* 0 nothing is there, 1 it is. */
  readonly there: Uint8Array
  readonly ink: Uint8Array
  readonly lean: Int8Array
  /* As the far lights leave it, packed. */
  readonly lit: Uint32Array

  constructor(readonly box: Frame) {
    const n = box.w * box.h
    this.there = new Uint8Array(n)
    this.ink = new Uint8Array(n * 3)
    this.lean = new Int8Array(n * 3)
    this.lit = new Uint32Array(n)
  }

  at(x: number, y: number): number {
    const { left, top, w, h } = this.box
    const i = Math.floor(x) - left
    const j = Math.floor(y) - top
    return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i
  }

  put(x: number, y: number, c: RGB, nx = 0, ny = 0, nz = 1): void {
    const o = this.at(x, y)
    if (o < 0) {
      return
    }
    this.there[o] = 1
    this.ink.set(c, o * 3)
    const n = 127 / (Math.hypot(nx, ny, nz) || 1)
    this.lean[o * 3] = nx * n
    this.lean[o * 3 + 1] = ny * n
    this.lean[o * 3 + 2] = nz * n
  }

  /* Only the colour, on what is there. */
  tint(x: number, y: number, c: RGB, a = 1): void {
    const o = this.at(x, y)
    if (o >= 0 && this.there[o] === 1) {
      for (let k = 0; k < 3; k++) {
        this.ink[o * 3 + k] += (c[k] - this.ink[o * 3 + k]) * a
      }
    }
  }

  cut(x: number, y: number): void {
    const o = this.at(x, y)
    if (o >= 0) {
      this.there[o] = 0
    }
  }

  has(x: number, y: number): boolean {
    const o = this.at(x, y)
    return o >= 0 && this.there[o] === 1
  }

  /* All that is on another one as well. */
  like({ there, ink, lean }: Plate): void {
    this.there.set(there)
    this.ink.set(ink)
    this.lean.set(lean)
  }

  /* Lit once by what is far away: her star, the world below, and next to nothing else. `sunny` 0: no light comes in. */
  bake(by: Baked): void {
    this.rows(by, 0, this.box.h)
  }

  /* The same a few rows at a time. */
  *baking(by: Baked): Generator<void> {
    for (let j = 0; j < this.box.h; j += ROWS) {
      this.rows(by, j, Math.min(this.box.h, j + ROWS))
      yield
    }
  }

  /* It shines of itself: no cell of it is darker than so much of its own colour. */
  burns(much: number): void {
    const { there, ink, lit } = this
    for (let o = 0; o < lit.length; o++) {
      if (there[o] === 1) {
        lit[o] = packed(ink[o * 3] * much, ink[o * 3 + 1] * much, ink[o * 3 + 2] * much)
      }
    }
  }

  /* All of a smaller one, where that lies in this one. */
  take({ there, ink, lean, lit, box: { left, top, w, h } }: Plate): void {
    for (let j = 0; j < h; j++) {
      const from = this.at(left, top + j)
      this.there.set(there.subarray(j * w, (j + 1) * w), from)
      this.ink.set(ink.subarray(j * w * 3, (j + 1) * w * 3), from * 3)
      this.lean.set(lean.subarray(j * w * 3, (j + 1) * w * 3), from * 3)
      this.lit.set(lit.subarray(j * w, (j + 1) * w), from)
    }
  }

  private rows({ sunny, dark, sun: at }: Baked, from: number, to: number): void {
    const { there, ink, lean, lit, box: { left, top, w } } = this
    const { sun, back } = LIGHT
    const { x: sx, y: sy } = at ?? sun
    for (let o = from * w; o < to * w; o++) {
      if (there[o] === 0) {
        lit[o] = 0
        continue
      }
      const k = o * 3
      const nx = lean[k] / 127
      const ny = lean[k + 1] / 127
      const nz = lean[k + 2] / 127
      const i = o % w
      const j = (o - i) / w
      const grain = bayer(i, j) * 0.8
      const a = stepped(nx * sx + ny * sy + nz * sun.z, grain) * sun.by * sunny
      const b = stepped(nx * back.x + ny * back.y + nz * back.z, grain) * back.by * sunny
      const deep = dark(i + left, j + top) * 2.2
      lit[o] = packed(litBy(0, ink[k], a, b, deep), litBy(1, ink[k + 1], a, b, deep), litBy(2, ink[k + 2], a, b, deep))
    }
  }
}
