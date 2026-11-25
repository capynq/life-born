import { wrapDelta } from '../../sim/period'
import { CIV } from './config'

/* The light graph the model runs on: positions (map units), richness, galaxy key and sysId per light, plus every neighbour within reach sorted by (distance, index). The caller builds it; the model reads no sim state. period 0 means no wrap. */
export interface LightGraph {
  n: number
  x: Float64Array
  y: Float64Array
  rich: Float64Array
  galaxy: Int32Array
  sys: Int32Array
  period: number
  nStart: Int32Array
  nIdx: Int32Array
  nDist: Float64Array
  /* exp(-d / distScale) per neighbour entry, and rich^richPow and rich^3 per light: the target weights, computed once. */
  nNear: Float64Array
  richW: Float64Array
  rich3: Float64Array
  galaxySize: Map<number, number>
  /* 1 while the light is live (a star that keeps a planet); probes aim only at live lights. The caller keeps it. */
  open: Uint8Array
}

export interface GraphInput {
  x: ArrayLike<number>
  y: ArrayLike<number>
  rich: ArrayLike<number>
  galaxy?: ArrayLike<number>
  sys?: ArrayLike<number>
  period?: number
  open?: ArrayLike<number>
}

export interface RichFacts {
  belts: number
  giants: number
  icyMoons: number
  z: number
  mass: number
}

/* A11: (1 + 0.5 belts + 0.3 ringed giants + 0.2 icy moons) x clamp(Z / Zsun, 0.3, 2) x 1.2 above one solar mass. */
export function richness(f: RichFacts): number {
  const r = CIV.rich
  const base = 1 + r.belt * f.belts + r.giant * f.giants + r.icy * f.icyMoons
  const metals = Math.min(r.zMax, Math.max(r.zMin, f.z))
  return base * metals * (f.mass > 1 ? r.heavy : 1)
}

function delta(a: number, b: number, period: number): number {
  return period > 0 ? wrapDelta(b - a, period) : b - a
}

export function lightDist(g: LightGraph, i: number, j: number): number {
  const dx = delta(g.x[i], g.x[j], g.period)
  const dy = delta(g.y[i], g.y[j], g.period)
  return Math.sqrt(dx * dx + dy * dy)
}

export function lightAngle(g: LightGraph, from: number, to: number): number {
  return Math.atan2(delta(g.y[from], g.y[to], g.period), delta(g.x[from], g.x[to], g.period))
}

interface Grid {
  cells: Map<number, number[]>
  cx: Int32Array
  cy: Int32Array
  nx: number
  ny: number
  wrap: boolean
}

function gridOf(x: Float64Array, y: Float64Array, period: number, reach: number): Grid {
  const n = x.length
  const cx = new Int32Array(n)
  const cy = new Int32Array(n)
  let nx: number
  let ny: number
  if (period > 0) {
    nx = Math.max(3, Math.floor(period / reach))
    ny = nx
    const size = period / nx
    for (let i = 0; i < n; i++) {
      cx[i] = Math.min(nx - 1, Math.floor((((x[i] % period) + period) % period) / size))
      cy[i] = Math.min(ny - 1, Math.floor((((y[i] % period) + period) % period) / size))
    }
  } else {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let i = 0; i < n; i++) {
      minX = Math.min(minX, x[i])
      minY = Math.min(minY, y[i])
      maxX = Math.max(maxX, x[i])
      maxY = Math.max(maxY, y[i])
    }
    nx = n === 0 ? 1 : Math.floor((maxX - minX) / reach) + 1
    ny = n === 0 ? 1 : Math.floor((maxY - minY) / reach) + 1
    for (let i = 0; i < n; i++) {
      cx[i] = Math.floor((x[i] - minX) / reach)
      cy[i] = Math.floor((y[i] - minY) / reach)
    }
  }
  const cells = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    const key = cy[i] * nx + cx[i]
    const list = cells.get(key)
    if (list === undefined) {
      cells.set(key, [i])
    } else {
      list.push(i)
    }
  }
  return { cells, cx, cy, nx, ny, wrap: period > 0 }
}

export function buildGraph(input: GraphInput, reach: number = CIV.reach): LightGraph {
  const n = input.x.length
  const x = Float64Array.from(input.x)
  const y = Float64Array.from(input.y)
  const rich = Float64Array.from(input.rich)
  const galaxy = input.galaxy === undefined ? new Int32Array(n) : Int32Array.from(input.galaxy)
  const sys = input.sys === undefined ? Int32Array.from({ length: n }, (_, i) => i) : Int32Array.from(input.sys)
  const period = input.period ?? 0
  const grid = gridOf(x, y, period, reach)
  const nStart = new Int32Array(n + 1)
  const idx: number[] = []
  const dist: number[] = []
  const found: [number, number][] = []
  for (let i = 0; i < n; i++) {
    found.length = 0
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        let gx = grid.cx[i] + ox
        let gy = grid.cy[i] + oy
        if (grid.wrap) {
          gx = (gx + grid.nx) % grid.nx
          gy = (gy + grid.ny) % grid.ny
        } else if (gx < 0 || gy < 0 || gx >= grid.nx || gy >= grid.ny) {
          continue
        }
        for (const j of grid.cells.get(gy * grid.nx + gx) ?? []) {
          if (j === i) {
            continue
          }
          const dx = delta(x[i], x[j], period)
          const dy = delta(y[i], y[j], period)
          const d = Math.sqrt(dx * dx + dy * dy)
          if (d <= reach) {
            found.push([d, j])
          }
        }
      }
    }
    found.sort((a, b) => a[0] - b[0] || a[1] - b[1])
    for (const [d, j] of found) {
      idx.push(j)
      dist.push(d)
    }
    nStart[i + 1] = idx.length
  }
  const nDist = Float64Array.from(dist)
  const galaxySize = new Map<number, number>()
  for (let i = 0; i < n; i++) {
    galaxySize.set(galaxy[i], (galaxySize.get(galaxy[i]) ?? 0) + 1)
  }
  return {
    n,
    x,
    y,
    rich,
    galaxy,
    sys,
    period,
    nStart,
    nIdx: Int32Array.from(idx),
    nDist,
    nNear: nDist.map((d) => Math.exp(-d / CIV.distScale)),
    richW: rich.map((r) => Math.pow(r, CIV.richPow)),
    rich3: rich.map((r) => r * r * r),
    galaxySize,
    open: input.open === undefined ? new Uint8Array(n).fill(1) : Uint8Array.from(input.open),
  }
}
