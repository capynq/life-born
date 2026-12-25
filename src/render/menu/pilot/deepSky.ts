import { Starfield } from '../../background'
import { pullSky } from '../../bang/singularity'
import { Camera } from '../../camera'
import { CloseHole } from '../../closeHole'
import type { Framebuffer } from '../../framebuffer'
import { FarGas } from './farGas'
import { bakeGas, MenuHole } from './menuHole'
import { PILOT_GAS, PILOT_SKY_SEED } from './pilotScene.constants'

/* What lies behind the pilot in one frame, in art pixels. */
export interface DeepPose {
  /* The middle of the gas, and of the hole. */
  gasX: number
  gasY: number
  x: number
  y: number
  time: number
  wake: number
  /* 0 to 1: the share of the gas that is there, and how large the hole still is. */
  gas: number
  size: number
  /* 0 to 1: how far the stars have been drawn in. */
  gather: number
}

/* The gas, the stars and the great hole behind the pilot: in the window of a card, and then over the whole view with nothing made anew. */
export class DeepSky {
  private readonly sky = new Starfield(PILOT_SKY_SEED)
  private readonly still = new Camera()
  private readonly lens = new CloseHole()
  private readonly discGas = bakeGas()
  private hole: MenuHole | null = null
  private card: FarGas | null = null
  private whole: FarGas | null = null
  private wholeFor = ''

  get shadow(): number {
    return this.hole?.shadow ?? 0
  }

  /* For a card so large, with a shadow of that radius. */
  fit(w: number, h: number, shadow: number): void {
    if (this.hole?.shadow !== shadow) {
      this.hole = new MenuHole(shadow, this.discGas)
    }
    const halfW = Math.ceil(w / 2) + 1
    const halfH = Math.ceil(h / 2) + 1
    if (this.card?.halfW !== halfW || this.card.halfH !== halfH) {
      this.card = new FarGas(halfW, halfH, PILOT_GAS)
      this.card.bake()
    }
  }

  /* The card's gas goes on over a view of `w` by `h`, its middle at (x, y): a slice a call, true once it is whole. */
  widen(x: number, y: number, w: number, h: number, budgetMs: number): boolean {
    const { card } = this
    if (card === null) {
      return false
    }
    const key = [Math.round(x), Math.round(y), w, h, card.halfW, card.halfH].join()
    if (this.whole === null || this.wholeFor !== key) {
      /* Steps of four keep the dither where the card has it. */
      const over = (half: number, at: number, all: number): number => half + 4 * Math.max(0, Math.ceil((Math.max(at, all - at) + 1 - half) / 4))
      this.whole = new FarGas(over(card.halfW, Math.round(x), w), over(card.halfH, Math.round(y), h), PILOT_GAS)
      this.wholeFor = key
    }
    return this.whole.bake(budgetMs)
  }

  draw(fb: Framebuffer, p: DeepPose, wide: boolean): void {
    if (p.gas > 0) {
      const sheet = wide ? this.whole : this.card
      sheet?.draw(fb, p.gasX, p.gasY, p.gas)
    }
    if (p.gather > 0) {
      this.sky.draw(fb, this.still, p.time)
      pullSky(fb, p.x, p.y, p.gather)
    } else {
      this.lens.view({ cx: p.x, cy: p.y, shadowPx: this.shadow })
      this.sky.draw(fb, this.still, p.time, this.lens)
    }
    if (p.size > 0) {
      this.hole?.draw(fb, p.x, p.y, p.time, p.wake, p.size)
    }
  }
}
