import type { ValueNoise3 } from '../../surface/noise'

/* Noise over a globe, held as a map that grows level by level (LB-134): each octave is sampled on the coarsest map that can hold it, and a finer level is the smoothly enlarged coarser one plus the octaves it adds. So a coarse map is the calm version of the fine one, and the fine one costs little more than its own last octave. */
const TAU = 2 * Math.PI
const LACUNARITY = 2.03
const GAIN = 0.5
/* The highest frequency (features per unit of the globe's radius) a map of this width carries: about two and a half texels a feature. */
const TEXELS_PER_FREQ = 16
/* The mean of (1 - |n|)^2 over the value noise: what a ridged octave too fine for the map adds. */
const RIDGE_MEAN = 0.6
const SHIFT = [17.1, 5.3, 9.7] as const
/* Catmull-Rom weights a quarter of a texel either side of a coarse one. */
const NEAR = [-0.0703125, 0.8671875, 0.2265625, -0.0234375] as const

export interface FieldSpec {
  noise: ValueNoise3
  freq: number
  octaves: number
  ridged?: boolean
  at?: readonly [number, number, number]
  /* Stretch of the y axis over the others: over one, features lie flat along the lanes of latitude and are as thin as that much higher a frequency. */
  tall?: number
  /* Three fields that push the point along x, y and z; null leaves that axis be. */
  warp?: { by: readonly (NoiseField | null)[]; amount: number }
  /* Moves a point, held in three numbers, before any of this: what a storm winds up. */
  bend?: (point: Float64Array) => void
}

const POINT = new Float64Array(3)

/* The unit directions of one map row's texels. */
export class RowDirs {
  readonly x: Float32Array
  readonly z: Float32Array
  y = 0
  lat = 0
  cl = 1
  private readonly cos: Float32Array
  private readonly sin: Float32Array

  constructor(readonly width: number) {
    this.x = new Float32Array(width)
    this.z = new Float32Array(width)
    this.cos = new Float32Array(width)
    this.sin = new Float32Array(width)
    for (let i = 0; i < width; i++) {
      const lon = -Math.PI + ((i + 0.5) / width) * TAU
      this.cos[i] = Math.cos(lon)
      this.sin[i] = Math.sin(lon)
    }
  }

  row(r: number): void {
    this.lat = Math.PI / 2 - ((r + 0.5) / (this.width / 2)) * Math.PI
    this.y = Math.sin(this.lat)
    this.cl = Math.cos(this.lat)
    for (let i = 0; i < this.width; i++) {
      this.x[i] = this.cl * this.cos[i]
      this.z[i] = this.cl * this.sin[i]
    }
  }
}

/* One row of a map twice the width of `src`, smoothly enlarged; the rows past a pole are the ones across it. `mid` is scratch of the coarse width. */
export function enlargeRow(src: Float32Array, width: number, r: number, mid: Float32Array, out: Float32Array, at: number): void {
  const w = width / 2
  const h = w / 2
  const base = r >> 1
  const dir = (r & 1) === 0 ? -1 : 1
  mid.fill(0)
  for (let k = 0; k < 4; k++) {
    let y = base + dir * (k - 1)
    let turn = 0
    if (y < 0) {
      y = -1 - y
      turn = w / 2
    } else if (y >= h) {
      y = 2 * h - 1 - y
      turn = w / 2
    }
    const f = NEAR[k]
    const o = y * w
    for (let i = 0; i < w; i++) {
      mid[i] += f * src[o + ((i + turn) & (w - 1))]
    }
  }
  const mask = w - 1
  for (let i = 0; i < w; i++) {
    const a = mid[(i - 2) & mask]
    const b = mid[(i - 1) & mask]
    const c = mid[i]
    const d = mid[(i + 1) & mask]
    const e = mid[(i + 2) & mask]
    out[at + 2 * i] = NEAR[0] * d + NEAR[1] * c + NEAR[2] * b + NEAR[3] * a
    out[at + 2 * i + 1] = NEAR[0] * b + NEAR[1] * c + NEAR[2] * d + NEAR[3] * e
  }
}

export class NoiseField {
  data = new Float32Array(0)
  private width = 0
  private from = new Float32Array(0)
  private mid = new Float32Array(0)
  private readonly norm: number
  private lo = 0
  private hi = 0

  constructor(private readonly spec: FieldSpec) {
    let norm = 0
    for (let o = 0; o < spec.octaves; o++) {
      norm += GAIN ** o
    }
    this.norm = 1 / norm
  }

  /* Whether the map holds any of it yet; before that it reads as zero (or a ridge's mean) everywhere. */
  get held(): boolean {
    return this.hi > 0
  }

  /* Starts the map of this width from the one held, which is half as wide (or absent, at the first level). */
  grow(width: number): void {
    this.from = this.data
    this.data = new Float32Array((width * width) / 2)
    this.mid = new Float32Array(width / 2)
    this.width = width
    this.lo = this.hi
    const finest = this.spec.freq * Math.max(1, this.spec.tall ?? 1)
    while (this.hi < this.spec.octaves && finest * LACUNARITY ** this.hi <= width / TEXELS_PER_FREQ) {
      this.hi++
    }
  }

  row(r: number, dirs: RowDirs): void {
    const { width, data, spec, lo, hi } = this
    const at = r * width
    const ridged = spec.ridged === true
    if (this.from.length > 0) {
      enlargeRow(this.from, width, r, this.mid, data, at)
    } else if (ridged) {
      data.fill(RIDGE_MEAN, at, at + width)
    }
    if (hi === lo) {
      return
    }
    const { noise, freq, warp, bend } = spec
    const [ax, ay, az] = spec.at ?? [0, 0, 0]
    const tall = spec.tall ?? 1
    const [bx, by, bz] = warp?.by ?? [null, null, null]
    const k = warp?.amount ?? 0
    const { x, z, y } = dirs
    for (let i = 0; i < width; i++) {
      const t = at + i
      let px = x[i]
      let py = y
      let pz = z[i]
      if (bend !== undefined) {
        POINT[0] = px
        POINT[1] = py
        POINT[2] = pz
        bend(POINT)
        px = POINT[0]
        py = POINT[1]
        pz = POINT[2]
      }
      if (bx !== null) {
        px += k * bx.data[t]
      }
      if (by !== null) {
        py += k * by.data[t]
      }
      if (bz !== null) {
        pz += k * bz.data[t]
      }
      let fx = px * freq + ax
      let fy = py * freq * tall + ay
      let fz = pz * freq + az
      let amp = this.norm
      let sum = 0
      for (let o = 0; o < hi; o++) {
        if (o >= lo) {
          const n = noise.sample(fx, fy, fz)
          if (ridged) {
            const e = 1 - Math.abs(n)
            sum += amp * (e * e - RIDGE_MEAN)
          } else {
            sum += amp * n
          }
        }
        amp *= GAIN
        fx = fx * LACUNARITY + SHIFT[0]
        fy = fy * LACUNARITY + SHIFT[1]
        fz = fz * LACUNARITY + SHIFT[2]
      }
      data[t] += sum
    }
  }

  /* Lets go of the coarser map once the level is whole. */
  done(): void {
    this.from = new Float32Array(0)
  }
}

/* A cell field of the world (its heights) as a map of the same kind: averaged down below the cells' own width, the cells themselves at it, and smoothly enlarged above. */
export class CellField {
  data: Float32Array
  private from: Float32Array | null = null
  private mid = new Float32Array(0)
  private width: number

  constructor(private readonly cells: Float32Array, private readonly cols: number) {
    this.data = cells
    this.width = cols
  }

  grow(width: number): void {
    this.width = width
    this.from = width > this.cols ? this.data : null
    this.data = width === this.cols ? this.cells : new Float32Array((width * width) / 2)
    this.mid = new Float32Array(width / 2)
  }

  row(r: number): void {
    if (this.from !== null) {
      enlargeRow(this.from, this.width, r, this.mid, this.data, r * this.width)
    } else if (this.width < this.cols) {
      this.average(r)
    }
  }

  private average(r: number): void {
    const k = this.cols / this.width
    for (let i = 0; i < this.width; i++) {
      let sum = 0
      for (let y = 0; y < k; y++) {
        for (let x = 0; x < k; x++) {
          sum += this.cells[(r * k + y) * this.cols + i * k + x]
        }
      }
      this.data[r * this.width + i] = sum / (k * k)
    }
  }

  done(): void {
    this.from = null
  }
}
