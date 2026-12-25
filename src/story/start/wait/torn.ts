import { hash, mix, smooth } from '../../base/math'
import { TORN } from './haze.constants'

const { side, coarse, rows } = TORN

/* What tears a cloud into threads: a picture of drifting smoke, 0 to 1, whose sides meet. */
export class Torn {
  readonly much = new Float32Array(side * side).fill(0.5)
  private done = 0

  /* A few rows a call. */
  bake(): void {
    const until = Math.min(side, this.done + rows)
    for (let j = this.done; j < until; j++) {
      for (let i = 0; i < side; i++) {
        /* Bent by itself, so that it runs in strands and not in lumps. */
        const x = i / side
        const y = j / side
        const bent = smoke(x, y, 3) - 0.5
        const other = smoke(y + 0.37, x + 0.11, 3) - 0.5
        this.much[j * side + i] = smooth(0.24, 0.78, smoke(x + bent * TORN.bends, y + other * TORN.bends, 4))
      }
    }
    this.done = until
  }
}

/* Noise of so many layers over a square whose sides meet. */
function smoke(x: number, y: number, layers: number): number {
  let sum = 0
  let all = 0
  let much = 1
  for (let k = 0, n = coarse; k < layers; k++, n *= 2, much *= 0.55) {
    sum += grain(x * n, y * n, n, k) * much
    all += much
  }
  return sum / all
}

function grain(x: number, y: number, n: number, layer: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = smooth(0, 1, x - i)
  const fy = smooth(0, 1, y - j)
  const at = (a: number, b: number): number => hash((((a % n) + n) % n) + (((b % n) + n) % n) * n, 71 + layer)
  return mix(mix(at(i, j), at(i + 1, j), fx), mix(at(i, j + 1), at(i + 1, j + 1), fx), fy)
}
