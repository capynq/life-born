import { Rng } from '../sim/rng'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'

const LAYER_COUNT = 3
const PARALLAX = [0.04, 0.09, 0.16] as const
const BRIGHT_CHANCE = 0.02
const BRIGHT_EMIT = 0.15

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
  private readonly bright: Uint8Array
  private readonly rates: Float64Array
  private readonly phases: Float64Array

  constructor(seed: number, starsPerLayer = 220, tileSize = 512) {
    this.count = starsPerLayer * LAYER_COUNT
    this.tileSize = tileSize
    this.xs = new Float64Array(this.count)
    this.ys = new Float64Array(this.count)
    this.layers = new Uint8Array(this.count)
    this.colors = new Uint8Array(this.count)
    this.bright = new Uint8Array(this.count)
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
          this.colors[s] = roll < 0.5 ? C.deep : C.navy
        } else if (layer === 1) {
          this.colors[s] = roll < 0.5 ? C.slate : C.steel
        } else {
          const isBright = roll < BRIGHT_CHANCE
          this.bright[s] = isBright ? 1 : 0
          this.colors[s] = isBright ? C.mist : rng.next() < 0.5 ? C.haze : C.mist
        }
        this.rates[s] = rng.range(0.8, 2.4)
        this.phases[s] = rng.range(0, 2 * Math.PI)
      }
    }
  }

  draw(fb: Framebuffer, cam: Camera, time: number): void {
    const tile = this.tileSize
    const zoomScale = Math.pow(cam.zoom, 0.25)
    for (let s = 0; s < this.count; s++) {
      const shift = PARALLAX[this.layers[s]] * zoomScale
      const wx = Math.round(positiveMod(this.xs[s] - cam.x * shift, tile)) % tile
      const wy = Math.round(positiveMod(this.ys[s] - cam.y * shift, tile)) % tile
      let color = this.colors[s]
      const isBright = this.bright[s] === 1
      if (isBright) {
        color = Math.sin(time * this.rates[s] + this.phases[s]) > 0 ? C.white : C.mist
      }
      for (let px = wx; px < fb.width; px += tile) {
        for (let py = wy; py < fb.height; py += tile) {
          if (isBright) {
            fb.emit(px, py, color, BRIGHT_EMIT)
          }
          fb.set(px, py, color)
        }
      }
    }
  }
}
