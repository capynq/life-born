import { THREAD_TILE, TILE_SEEDS, WISP } from './bangTiles.constants'
import { sloped, wrapped } from './tileNoise'

const MASK = THREAD_TILE - 1

/* The wisps' tile, a row at a time: first the grains, then each place the mean of the grains along the flow through it, weighted to fade at both ends. */
export class WispBake {
  readonly out = new Uint8Array(THREAD_TILE * THREAD_TILE)
  mean = 0
  private readonly grains = new Float32Array(THREAD_TILE * THREAD_TILE)
  private readonly drawn = new Float32Array(THREAD_TILE * THREAD_TILE)
  private readonly flowX = new Float32Array(THREAD_TILE * THREAD_TILE)
  private readonly flowY = new Float32Array(THREAD_TILE * THREAD_TILE)

  prepare(row: number): void {
    const y = row / THREAD_TILE
    const n = WISP.flowCells
    const d = 1 / 64
    for (let i = 0; i < THREAD_TILE; i++) {
      const x = i / THREAD_TILE
      const o = row * THREAD_TILE + i
      const here = sloped(x * n, y * n, n, TILE_SEEDS.flow)
      const dx = sloped(x * n + d, y * n, n, TILE_SEEDS.flow) - here
      const dy = sloped(x * n, y * n + d, n, TILE_SEEDS.flow) - here
      const by = 1 / (Math.hypot(dx, dy) + 1e-6)
      this.flowX[o] = dy * by * WISP.stepPx
      this.flowY[o] = -dx * by * WISP.stepPx
      this.grains[o] = wrapped(x * WISP.grains, y * WISP.grains, WISP.grains, TILE_SEEDS.grain) - 0.5
    }
  }

  draw(row: number): void {
    const { grains, flowX, flowY } = this
    for (let i = 0; i < THREAD_TILE; i++) {
      let sum = grains[row * THREAD_TILE + i]
      for (const way of [1, -1]) {
        let x = i
        let y = row
        for (let k = 1; k <= WISP.half; k++) {
          const at = ((y & MASK) * THREAD_TILE) + (x & MASK)
          x += flowX[at] * way
          y += flowY[at] * way
          sum += grains[((y & MASK) * THREAD_TILE) + (x & MASK)] * (1 - k / (WISP.half + 1))
        }
      }
      this.drawn[row * THREAD_TILE + i] = sum
    }
  }

  finish(): void {
    let square = 0
    for (const v of this.drawn) {
      square += v * v
    }
    const by = 1 / Math.sqrt(square / this.drawn.length)
    let sum = 0
    for (let i = 0; i < this.drawn.length; i++) {
      const v = Math.min(1, Math.max(0, (this.drawn[i] * by - WISP.from) / WISP.over))
      this.out[i] = Math.round(255 * v)
      sum += this.out[i]
    }
    this.mean = sum / this.out.length
  }
}
