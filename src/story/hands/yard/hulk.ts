import type { Screen } from '../../base/screen'
import type { Ground, SunWay } from '../../land/ground/ground'
import { SHADE, SHEET } from './wreck.constants'
import { wreckSheet, type Sheet } from './wreckSheet'
import type { Wreck } from './yard'

const { n: N } = SHEET
const MID = N / 2

/* The old ship's picture, painted once for a ground and then only laid down. */
export class Hulk {
  private sheet: Sheet | null = null
  private of: Ground | null = null

  /* Whether a place about her middle is hull and not sand or air. */
  readonly holds = (i: number, j: number): boolean => this.sheet !== null && i > -MID && j > -MID && i < MID && j < MID && this.sheet[((j + MID) * N + i + MID) * 4 + 3] === 1

  prepare(w: Wreck, g: Ground): Sheet {
    if (this.sheet === null || this.of !== g) {
      this.sheet = wreckSheet(w.heading, g)
      this.of = g
    }
    return this.sheet
  }

  paint(p: Screen, w: Wreck, g: Ground, x: number, y: number): void {
    const px = this.prepare(w, g)
    const X = Math.round(x) - MID
    const Y = Math.round(y) - MID
    if (X < -N * 1.5 || Y < -N * 1.5 || X > p.w + N / 2 || Y > p.h + N / 2) {
      return
    }
    shadow(p, px, X, Y, g.sun)
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const o = (j * N + i) * 4
        if (px[o + 3] > 0) {
          p.set(X + i, Y + j, px[o], px[o + 1], px[o + 2], px[o + 3])
        }
      }
    }
  }
}

/* A long shadow away from the sun. */
function shadow(p: Screen, px: Sheet, X: number, Y: number, sun: SunWay): void {
  for (let j = 0; j < N; j++) {
    for (let i = j % 2; i < N; i += 2) {
      if (px[(j * N + i) * 4 + 3] !== 1) {
        continue
      }
      for (let k = 1; k < 4; k++) {
        const a = X + i - Math.round(sun.x * k * 7)
        const b = Y + MID + Math.round((j - MID) * 0.8 - sun.y * k * 5) + 4
        if (k < 2 || (a + b) % 2 === 0) {
          p.ink(a, b, SHADE, 0.16)
        }
      }
    }
  }
}
