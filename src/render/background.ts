import { Rng } from '../sim/rng'
import type { Camera } from './camera'
import { Z0 } from './closeup'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { starTime } from './starTime'

const LAYER_COUNT = 3
const PARALLAX = [0.01, 0.03, 0.06] as const
const TWINKLE_LAYER = 2
const TWINKLE_CHANCE = 0.02
const TWINKLE_PERIOD_MIN_S = 8
const TWINKLE_PERIOD_MAX_S = 20
const TAU = 2 * Math.PI

function positiveMod(a: number, m: number): number {
  return ((a % m) + m) % m
}

export class Starfield {
  readonly count: number
  readonly tileSize: number
  private readonly xs: Float64Array
  private readonly ys: Float64Array
  private readonly layers: Uint8Array
  private readonly colors: Uint8Array
  private readonly twinkles: Uint8Array
  private readonly rates: Float64Array
  private readonly phases: Float64Array

  constructor(seed: number, starsPerLayer = 160, tileSize = 512) {
    this.count = starsPerLayer * LAYER_COUNT
    this.tileSize = tileSize
    this.xs = new Float64Array(this.count)
    this.ys = new Float64Array(this.count)
    this.layers = new Uint8Array(this.count)
    this.colors = new Uint8Array(this.count)
    this.twinkles = new Uint8Array(this.count)
    this.rates = new Float64Array(this.count)
    this.phases = new Float64Array(this.count)

    const rng = new Rng(seed)
    for (let layer = 0; layer < LAYER_COUNT; layer++) {
      for (let i = 0; i < starsPerLayer; i++) {
        const s = layer * starsPerLayer + i
        this.xs[s] = rng.range(0, tileSize)
        this.ys[s] = rng.range(0, tileSize)
        this.layers[s] = layer
        const roll = rng.next()
        if (layer === 0) {
          this.colors[s] = roll < 0.5 ? C.abyss : C.deep
        } else if (layer === 1) {
          this.colors[s] = roll < 0.5 ? C.deep : C.navy
        } else {
          this.colors[s] = roll < 0.5 ? C.navy : C.slate
        }
        const twinkles = layer === TWINKLE_LAYER && rng.next() < TWINKLE_CHANCE
        this.twinkles[s] = twinkles ? 1 : 0
        const period = twinkles ? rng.range(TWINKLE_PERIOD_MIN_S, TWINKLE_PERIOD_MAX_S) : 1
        this.rates[s] = TAU / period
        this.phases[s] = rng.range(0, TAU)
      }
    }
  }

  draw(fb: Framebuffer, cam: Camera, time: number, lens?: { plotStar(fb: Framebuffer, x: number, y: number, color: number): void }): void {
    const tile = this.tileSize
    const zoomScale = Math.pow(Math.min(cam.zoom, Z0), 0.25)
    const at = starTime(time)
    for (let s = 0; s < this.count; s++) {
      const shift = PARALLAX[this.layers[s]] * zoomScale
      const wx = Math.round(positiveMod(this.xs[s] - cam.x * shift, tile)) % tile
      const wy = Math.round(positiveMod(this.ys[s] - cam.y * shift, tile)) % tile
      let color = this.colors[s]
      if (this.twinkles[s] === 1) {
        const lit = Math.sin(at * this.rates[s] + this.phases[s]) > 0
        color = lit ? C.steel : C.slate
      }
      for (let px = wx; px < fb.width; px += tile) {
        for (let py = wy; py < fb.height; py += tile) {
          if (lens === undefined) {
            fb.set(px, py, color)
          } else {
            lens.plotStar(fb, px, py, color)
          }
        }
      }
    }
  }
}
