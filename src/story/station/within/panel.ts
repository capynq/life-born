import { BAYER, clamp } from '../../base/math'
import { Screen } from '../../base/screen'
import { learns, shine, type Lamp } from '../look/lights'
import { Plate, type Frame } from '../look/plate'
import { layCells } from '../yard/piece'
import { SHADE, SWEEP } from './rooms.constants'

/* One room of the house with the wall toward us open: painted once with its lamps out, and once with them burning. */
export class Panel {
  ready = false
  private readonly dark: Uint32Array
  private readonly lit: Uint32Array
  /* How much of each column is open. */
  private readonly shares: Float32Array
  /* How much of the lamps it has. */
  private readonly lights: Float32Array

  constructor(readonly box: Frame, private readonly night: readonly Lamp[], private readonly lamps: readonly Lamp[]) {
    this.dark = new Uint32Array(box.w * box.h)
    this.lit = new Uint32Array(box.w * box.h)
    this.shares = new Float32Array(box.w)
    this.lights = new Float32Array(box.w)
  }

  *make(lay: (p: Plate) => Generator<void>): Generator<void> {
    const { box, box: { left, top, w, h } } = this
    const p = new Plate(box)
    yield* lay(p)
    yield* p.baking({ sunny: 0, dark: () => SHADE })
    const s = new Screen()
    s.size(w, h, false)
    s.px32.set(p.lit)
    yield
    for (const lamp of this.night) {
      yield* learns(lamp.r)
      shine(s, p, -left, -top, lamp)
      yield
    }
    this.dark.set(s.px32)
    for (const lamp of this.lamps) {
      yield* learns(lamp.r)
      shine(s, p, -left, -top, lamp)
      yield
    }
    this.lit.set(s.px32)
    this.ready = true
  }

  /* `light`: how much of its lamps burns. `front`: up to which column the wall is open; `open`: how far, where it is; `by`: the light of each column, where that is not the same. */
  paint(s: Screen, X: number, Y: number, light: number, front: number, open = 1, by?: (x: number) => number): void {
    const { box, box: { left, top, w, h }, dark, lit, shares, lights } = this
    if (!this.ready || front <= left) {
      return
    }
    const whole = open >= 1 && front >= left + w + SWEEP.soft
    if (by === undefined && whole && (light === 0 || light === 1)) {
      layCells(s, light === 1 ? lit : dark, box, X, Y)
      return
    }
    for (let i = 0; i < w; i++) {
      lights[i] = by === undefined ? light : by(left + i)
      shares[i] = whole ? 1 : open * clamp((front - left - i) / SWEEP.soft)
    }
    const [L, T] = [X + left, Y + top]
    const [x0, x1] = [Math.max(0, L), Math.min(s.w, L + w)]
    for (let j = Math.max(0, T); j < Math.min(s.h, T + h); j++) {
      for (let i = x0, o = (j - T) * w + x0 - L; i < x1; i++, o++) {
        const grain = BAYER[((j & 3) << 2) | (i & 3)]
        const c = grain < lights[i - L] ? lit[o] : dark[o]
        if (c !== 0 && grain < shares[i - L]) {
          s.px32[j * s.w + i] = c
        }
      }
    }
  }
}
