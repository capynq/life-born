import { PALETTE_ABGR } from '../../../render/palette'
import { HeroPaint } from '../../../render/touch/heroPaint'
import { clamp, mix, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { CAUGHT, FLUNG, REEL } from './flung.constants'

/* Where the touch left him, in cells of the picture. */
export interface FlungFrom {
  x: number
  y: number
  size: number
  lean: number
}

const NONE = 255

/* The pilot in the burst: it throws him back from the point, and his line brings him home under his ship's glass. */
export class Flung {
  private readonly hero = new HeroPaint()

  constructor(private readonly from: FlungFrom, private readonly calm: boolean) {}

  /* Whether he is in his ship by now. */
  home(since: number): boolean {
    return since >= (this.calm ? 1 : FLUNG.to)
  }

  /* How bright her glass is because he has come in, 0 to 1. */
  lamp(since: number): number {
    const t = since - (this.calm ? 1 : FLUNG.to)
    return CAUGHT.much * smooth(-CAUGHT.up, 0, t) * (1 - smooth(CAUGHT.stays, CAUGHT.out, t))
  }

  /* `x` and `y`: her glass on the picture; `len`: her length. */
  paint(s: Screen, since: number, x: number, y: number, len: number): void {
    if (this.home(since)) {
      return
    }
    const { from, hero, calm } = this
    const t = calm ? 0 : clamp((since - FLUNG.from) / (FLUNG.to - FLUNG.from))
    /* Off at once, slower, then drawn in. */
    const way = mix(1 - (1 - t) ** 2.2, t, 0.45)
    const swing = Math.sin(t * Math.PI) * FLUNG.swings * s.h
    const px = mix(from.x, x, way) + swing * 0.8
    const py = mix(from.y, y, way) - swing
    const size = Math.max(6, mix(from.size, Math.max(8, len * FLUNG.small), smooth(0, 1, t)))
    const shown = calm ? 1 - smooth(0, 1, since) : 1 - smooth(1 - FLUNG.goes, 1, t)
    const mx = s.w / 2
    const my = s.h / 2
    const off = Math.max(1, Math.hypot(mx - px, my - py))
    const toFire = (d: number): number => d / off
    hero.paint({
      x: px, y: py, size,
      lean: from.lean + t * (2 - t) * FLUNG.turns * TAU,
      toX: mx, toY: my, out: 1 - smooth(0, 0.2, t), time: since, wide: smooth(0, 0.12, t) * (1 - smooth(0.7, 1, t)),
      lightX: mx, lightY: my, cold: 0.35 * (1 - t),
      fireX: toFire(mx - px), fireY: toFire(my - py), fire: 1.3, star: 1.25, charge: 0,
    })
    if (!calm) {
      this.line(s, x, y, t)
    }
    this.lay(s, shown)
  }

  private lay(s: Screen, shown: number): void {
    const { side, left, top, ink } = this.hero
    for (let y = Math.max(0, -top); y < Math.min(side, s.h - top); y++) {
      for (let x = Math.max(0, -left); x < Math.min(side, s.w - left); x++) {
        const i = ink[y * side + x]
        if (i !== NONE && (shown >= 1 || ((x * 7 + y * 5) % 16) / 16 < shown)) {
          s.px32[(top + y) * s.w + left + x] = PALETTE_ABGR[i]
        }
      }
    }
  }

  private line(s: Screen, x: number, y: number, t: number): void {
    const { packX, packY } = this.hero
    const long = Math.hypot(x - packX, y - packY)
    const slack = long * REEL.hangs * (1 - t)
    const steps = Math.min(REEL.steps, Math.ceil(long * 1.4))
    for (let k = 0; k <= steps; k++) {
      const f = k / Math.max(1, steps)
      const off = Math.sin(f * Math.PI) * slack + Math.sin(f * 9 + t * 14) * slack * 0.25
      const c: RGB = [mix(REEL.near[0], REEL.far[0], f), mix(REEL.near[1], REEL.far[1], f), mix(REEL.near[2], REEL.far[2], f)]
      s.ink(Math.round(mix(packX, x, f) + off * 0.5), Math.round(mix(packY, y, f) + off), c)
    }
  }
}
