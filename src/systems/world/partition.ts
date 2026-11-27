import { hash32 } from '../../sim/rng'
import { ValueNoise3 } from '../../surface/noise'
import { SALT, WORLD } from './config'

const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const JITTER = 0.06
const WARP = 0.075
const WARP_FREQ = 4.2
const GRID = 8
const SLACK = 0.36

/* The fixed partition of the sphere into WORLD.regions warped Voronoi cells (design 3.2): seeds on a Fibonacci lattice with a keyed jitter, and a noise warp of the sample point. It depends on the world seed only, so the page and the model cut the same regions, and region ids never change. */
export interface Partition {
  seed: number
  n: number
  sx: Float64Array
  sy: Float64Array
  sz: Float64Array
  noise: ValueNoise3
  perm: Uint8Array
  vals: Float32Array
  /* Candidate seeds per box of a grid over the warped point: every seed within SLACK (chord) of the box, which covers every nearest seed. */
  bStart: Int32Array
  bIdx: Int16Array
}

function unitOf(seed: number, k: number, salt: number): number {
  return hash32(hash32(seed, salt), k) / 4294967296
}

function axis(v: number): number {
  const k = Math.floor((v + 1) * (GRID / 2))
  return k < 0 ? 0 : k >= GRID ? GRID - 1 : k
}

/* The cell of a GRID^3 box grid over [-1, 1]^3 that holds a point: no trigonometry per sample. */
function bucketOf(x: number, y: number, z: number): number {
  return (axis(x) * GRID + axis(y)) * GRID + axis(z)
}

function boxGap(lo: number, v: number): number {
  const hi = lo + 2 / GRID
  return v < lo ? lo - v : v > hi ? v - hi : 0
}

function boxRange(v: number): [number, number] {
  let lo = 0
  while (lo < GRID - 1 && boxGap(-1 + (lo * 2) / GRID, v) > SLACK) {
    lo++
  }
  let hi = GRID - 1
  while (hi > lo && boxGap(-1 + (hi * 2) / GRID, v) > SLACK) {
    hi--
  }
  return [lo, hi]
}

export function buildPartition(seed: number): Partition {
  const n = WORLD.regions
  const sx = new Float64Array(n)
  const sy = new Float64Array(n)
  const sz = new Float64Array(n)
  for (let k = 0; k < n; k++) {
    const y0 = 1 - (2 * (k + 0.5)) / n
    const r0 = Math.sqrt(1 - y0 * y0)
    const a = GOLDEN * k + 2 * Math.PI * unitOf(seed, 0, SALT.partition)
    let x = r0 * Math.cos(a) + JITTER * (unitOf(seed, k * 3, SALT.partition) - 0.5)
    let y = y0 + JITTER * (unitOf(seed, k * 3 + 1, SALT.partition) - 0.5)
    let z = r0 * Math.sin(a) + JITTER * (unitOf(seed, k * 3 + 2, SALT.partition) - 0.5)
    const l = Math.hypot(x, y, z)
    x /= l
    y /= l
    z /= l
    sx[k] = x
    sy[k] = y
    sz[k] = z
  }
  const lists: number[][] = Array.from({ length: GRID * GRID * GRID }, () => [])
  /* Seeds in id order, each tried only on the boxes whose own axis gaps are within SLACK (a box farther on any one axis fails the full test too). */
  for (let k = 0; k < n; k++) {
    const [x0, x1] = boxRange(sx[k])
    const [y0, y1] = boxRange(sy[k])
    const [z0, z1] = boxRange(sz[k])
    for (let i = x0; i <= x1; i++) {
      const gx = boxGap(-1 + (i * 2) / GRID, sx[k])
      for (let j = y0; j <= y1; j++) {
        const gy = boxGap(-1 + (j * 2) / GRID, sy[k])
        for (let m = z0; m <= z1; m++) {
          const gz = boxGap(-1 + (m * 2) / GRID, sz[k])
          if (gx * gx + gy * gy + gz * gz <= SLACK * SLACK) {
            lists[(i * GRID + j) * GRID + m].push(k)
          }
        }
      }
    }
  }
  const bStart = new Int32Array(lists.length + 1)
  let total = 0
  lists.forEach((list, b) => {
    bStart[b] = total
    total += list.length
  })
  bStart[lists.length] = total
  const bIdx = new Int16Array(total)
  lists.forEach((list, b) => bIdx.set(list, bStart[b]))
  const noise = new ValueNoise3(hash32(seed, SALT.warp))
  return { seed, n, sx, sy, sz, noise, perm: noise['perm'], vals: noise['vals'], bStart, bIdx }
}

/* ValueNoise3.sample on the partition's own tables, step for step (the warp's hot path, without the method calls). */
function sample(p: Uint8Array, v: Float32Array, x: number, y: number, z: number): number {
  const xf = Math.floor(x)
  const yf = Math.floor(y)
  const zf = Math.floor(z)
  const fx = x - xf
  const fy = y - yf
  const fz = z - zf
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
  const x0 = xf & 255
  const y0 = yf & 255
  const z0 = zf & 255
  const a = p[x0] + y0
  const b = p[(x0 + 1) & 255] + y0
  const aa = p[a] + z0
  const ab = p[a + 1] + z0
  const ba = p[b] + z0
  const bb = p[b + 1] + z0
  const c000 = v[p[aa]]
  const c001 = v[p[aa + 1]]
  const c010 = v[p[ab]]
  const c011 = v[p[ab + 1]]
  const k00 = c000 + (v[p[ba]] - c000) * ux
  const k01 = c001 + (v[p[ba + 1]] - c001) * ux
  const k10 = c010 + (v[p[bb]] - c010) * ux
  const k11 = c011 + (v[p[bb + 1]] - c011) * ux
  const k0 = k00 + (k10 - k00) * uy
  const k1 = k01 + (k11 - k01) * uy
  return k0 + (k1 - k0) * uz
}

/* ValueNoise3.fbm at two octaves, in the same order of operations. */
export function fbm2(p: Partition, x: number, y: number, z: number): number {
  let sum = 0
  sum += sample(p.perm, p.vals, x, y, z)
  sum += 0.5 * sample(p.perm, p.vals, x * 2.03 + 17.1, y * 2.03 + 5.3, z * 2.03 + 9.7)
  return sum / 1.5
}

function warped(p: Partition, x: number, y: number, z: number, out: Float64Array): void {
  const f = WARP_FREQ
  const wx = x + WARP * fbm2(p, x * f + 3.1, y * f + 7.7, z * f + 1.3)
  const wy = y + WARP * fbm2(p, x * f + 17.9, y * f + 5.2, z * f + 11.4)
  const wz = z + WARP * fbm2(p, x * f + 29.3, y * f + 23.6, z * f + 19.8)
  const l = Math.hypot(wx, wy, wz)
  out[0] = wx / l
  out[1] = wy / l
  out[2] = wz / l
}

const scratch = new Float64Array(3)

/* The nearest seed to the warped point, scanning every seed: the reference the bucket search must equal. */
export function regionAtBrute(p: Partition, x: number, y: number, z: number): number {
  warped(p, x, y, z, scratch)
  let best = 0
  let bestDot = -2
  for (let k = 0; k < p.n; k++) {
    const d = p.sx[k] * scratch[0] + p.sy[k] * scratch[1] + p.sz[k] * scratch[2]
    if (d > bestDot) {
      bestDot = d
      best = k
    }
  }
  return best
}

/* The region of a unit direction: a continuous function of position that depends on the seed only. Ties go to the lower id, as in the brute scan. */
export function regionAt(p: Partition, x: number, y: number, z: number): number {
  warped(p, x, y, z, scratch)
  const qx = scratch[0]
  const qy = scratch[1]
  const qz = scratch[2]
  const b = bucketOf(qx, qy, qz)
  let best = -1
  let bestDot = -2
  for (let i = p.bStart[b]; i < p.bStart[b + 1]; i++) {
    const k = p.bIdx[i]
    const d = p.sx[k] * qx + p.sy[k] * qy + p.sz[k] * qz
    if (d > bestDot || (d === bestDot && k < best)) {
      bestDot = d
      best = k
    }
  }
  return best
}

/* The region of every cell centre of a cols x rows equirectangular map (the surface's grid). */
export function cellRegions(p: Partition, cols: number, rows: number): Uint8Array {
  const out = new Uint8Array(cols * rows)
  const cosLon = new Float64Array(cols)
  const sinLon = new Float64Array(cols)
  for (let col = 0; col < cols; col++) {
    const lon = -Math.PI + ((col + 0.5) * 2 * Math.PI) / cols
    cosLon[col] = Math.cos(lon)
    sinLon[col] = Math.sin(lon)
  }
  for (let row = 0; row < rows; row++) {
    const lat = Math.PI / 2 - ((row + 0.5) * Math.PI) / rows
    const cl = Math.cos(lat)
    const y = Math.sin(lat)
    for (let col = 0; col < cols; col++) {
      out[row * cols + col] = regionAt(p, cl * cosLon[col], y, cl * sinLon[col])
    }
  }
  return out
}
