import { hash32 } from '../../../sim/rng'
import { FAMILY, PATCH_COLS, PATCH_ROWS, VIEW_H, VIEW_W, type CloserSite } from '../types'
import { BEND, CELL, GRID, KEEP, LEVEL, REACH_FRONT, REACH_X, REACH_Y, RIVER_HALF, SANDY, SHELF, SHORE, SPRING, WEEDS, WOODED } from './landform.constants'
import { FORE } from './field'
import { clamp, mix, smoothstep, TableNoise } from './noise'

/* The middle of the core in ground units: the site itself. */
export const MID_X = VIEW_W / 2
export const MID_Y = VIEW_H / 2 / FORE

const COLS = Math.ceil((VIEW_W + REACH_X * 2) / GRID) + 2
const ROWS = Math.ceil((VIEW_H / FORE + REACH_Y + REACH_FRONT) / GRID) + 2
const FAR = 99

interface Spot {
  x: number
  y: number
}

/* The shape of the land round a town, in ground units from the core's corner, read from the world's own cells: where water stands, how high the ground is, how wooded, sandy and cold it is, and how far the river runs. It never depends on the window or on the town, so a town and its fields can read it anywhere. */
export class Landform {
  readonly seed: number
  readonly noise: TableNoise
  readonly shelf: boolean
  /* The floor of a sea under ice: no frost, no shore, weed for woods. */
  readonly deep: boolean
  /* Whether a river comes within reach of the town, and the lines the rivers run. */
  readonly rivers: Spot[][] = []
  private readonly wet = new Float32Array(COLS * ROWS)
  private readonly high = new Float32Array(COLS * ROWS)
  private readonly stream = new Float32Array(COLS * ROWS).fill(FAR)
  private readonly tree = new Float32Array(COLS * ROWS)
  private readonly sand = new Float32Array(COLS * ROWS)
  private readonly chill = new Float32Array(COLS * ROWS)

  constructor(readonly site: CloserSite, readonly family: number) {
    this.seed = hash32(site.key, 0x6c616e64)
    this.noise = new TableNoise(this.seed)
    this.shelf = family === FAMILY.tidewright
    this.deep = family === FAMILY.deepglow
    this.layRivers()
    this.fill()
  }

  /* Over SHORE is water; the reading runs on into the deep and up the land. */
  water(x: number, y: number): number {
    return this.read(this.wet, x, y) + 0.05 * (this.noise.at(x / 9, y / 9) - 0.5) + 0.03 * (this.noise.at(x / 3.7, y / 3.7) - 0.5)
  }

  /* Distance to the middle of a river, less half its width: below 0 is in the river. */
  river(x: number, y: number): number {
    return this.read(this.stream, x, y)
  }

  isWater(x: number, y: number): boolean {
    return this.water(x, y) > SHORE || this.river(x, y) < 0
  }

  /* Whether this people can put a street or a house here: on firm ground, or for the people of the shelf in water a pole can stand in. */
  dry(x: number, y: number): boolean {
    const wet = this.water(x, y)
    return this.shelf ? wet < SHORE + SHELF * 0.8 : wet < SHORE - 0.02 && this.river(x, y) > 1.5
  }

  height(x: number, y: number): number {
    return this.read(this.high, x, y)
  }

  wood(x: number, y: number): number {
    return this.read(this.tree, x, y)
  }

  sandy(x: number, y: number): number {
    return this.read(this.sand, x, y)
  }

  cold(x: number, y: number): number {
    return this.read(this.chill, x, y)
  }

  /* How steep the ground is: height gained over one unit. */
  steep(x: number, y: number): number {
    return Math.hypot(this.height(x + 3, y) - this.height(x - 3, y), this.height(x, y + 3) - this.height(x, y - 3)) / 6
  }

  private read(field: Float32Array, x: number, y: number): number {
    const u = clamp((x + REACH_X) / GRID, 0, COLS - 1.001)
    const v = clamp((y + REACH_Y) / GRID, 0, ROWS - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fx = u - i
    const fy = v - j
    const o = j * COLS + i
    const a = field[o]
    const b = field[o + 1]
    const c = field[o + COLS]
    const d = field[o + COLS + 1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }

  private patch(field: ArrayLike<number>, x: number, y: number): number {
    const u = clamp((x - MID_X) / CELL + PATCH_COLS / 2 - 0.5, 0, PATCH_COLS - 1.001)
    const v = clamp((y - MID_Y) / CELL + PATCH_ROWS / 2 - 0.5, 0, PATCH_ROWS - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fx = smoothstep(0, 1, u - i)
    const fy = smoothstep(0, 1, v - j)
    const o = j * PATCH_COLS + i
    const a = field[o]
    const b = field[o + 1]
    const c = field[o + PATCH_COLS]
    const d = field[o + PATCH_COLS + 1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }

  /* The same for what changes slowly over a land: each cell runs out over its neighbours, so no edge of a cell is to be seen. */
  private spread(field: ArrayLike<number>, x: number, y: number): number {
    const u = clamp((x - MID_X) / CELL + PATCH_COLS / 2 - 0.5, 0, PATCH_COLS - 1)
    const v = clamp((y - MID_Y) / CELL + PATCH_ROWS / 2 - 0.5, 0, PATCH_ROWS - 1)
    const ci = Math.round(u)
    const cj = Math.round(v)
    const [s, t] = [u - ci, v - cj]
    let sum = 0
    for (let dj = -1; dj <= 1; dj++) {
      const wy = dj === 0 ? 0.75 - t * t : 0.5 * (0.5 + dj * t) ** 2
      const row = clamp(cj + dj, 0, PATCH_ROWS - 1) * PATCH_COLS
      for (let di = -1; di <= 1; di++) {
        const wx = di === 0 ? 0.75 - s * s : 0.5 * (0.5 + di * s) ** 2
        sum += wx * wy * field[row + clamp(ci + di, 0, PATCH_COLS - 1)]
      }
    }
    return sum
  }

  private fill(): void {
    const { site, noise } = this
    const n = site.biome.length
    const wooded = Float32Array.from({ length: n }, (_, k) => WOODED[site.biome[k]])
    const sandy = Float32Array.from({ length: n }, (_, k) => Math.max(site.sand[k], SANDY[site.biome[k]]))
    for (let j = 0; j < ROWS; j++) {
      const y = j * GRID - REACH_Y
      for (let i = 0; i < COLS; i++) {
        const x = i * GRID - REACH_X
        const o = j * COLS + i
        const warpX = x + BEND * (noise.fbm(x / 88 + 3, y / 88) - 0.5)
        const warpY = y + BEND * (noise.fbm(x / 88, y / 88 + 7) - 0.5)
        const off = Math.hypot(x - MID_X, y - MID_Y)
        const wet = this.shelf ? this.shelfAt(warpX, warpY, x, y) : this.patch(site.water, warpX, warpY) + 0.62 * (noise.fbm(x / 74 + 11, y / 74) - 0.5) - 0.9 * (1 - smoothstep(KEEP * 0.4, KEEP * 1.7, off))
        this.wet[o] = wet
        this.high[o] = this.heightAt(x, y, warpX, warpY, off, wet, this.stream[o])
        this.tree[o] = this.deep ? WEEDS : this.spread(wooded, warpX, warpY)
        this.sand[o] = this.spread(sandy, warpX, warpY)
        this.chill[o] = this.deep ? 0 : this.spread(site.cold, warpX, warpY)
      }
    }
  }

  /* A shelf sea: low islands and bars where the water is shallowest, open water between. */
  private shelfAt(wx: number, wy: number, x: number, y: number): number {
    const bar = this.patch(this.site.shallow, wx, wy) * 0.3 + this.noise.fbm(x / 60 + 5, y / 60)
    return 1.02 - bar * 0.78
  }

  private heightAt(x: number, y: number, wx: number, wy: number, off: number, wet: number, stream: number): number {
    const { noise, site } = this
    const rough = this.shelf ? 0 : this.spread(site.rough, wx, wy) + 0.9 * (noise.fbm(x / 80 + 40, y / 80) - 0.5)
    const hills = smoothstep(0.2, 0.92, rough)
    const level = smoothstep(LEVEL[0], LEVEL[1], off)
    const roll = 7 * (noise.fbm(x / 66 + 20, y / 66 + 9) - 0.32) * mix(0.55, 1, level)
    const up = roll + hills * mix(0.22, 1, level) * (7 + 40 * noise.ridge(x / 92, y / 92))
    const shore = smoothstep(SHORE - 0.01, SHORE - 0.26, wet)
    const valley = smoothstep(2, 40, stream)
    return 1.4 + Math.max(0, up) * shore * mix(0.12, 1, valley)
  }

  /* The rivers run through the middles of the cells the world gives them, in one curve from the first to the last, bending as a river does. */
  private layRivers(): void {
    const { site } = this
    const fed = new Uint8Array(site.river.length)
    for (let c = 0; c < fed.length; c++) {
      if (site.river[c] !== 0 && site.down[c] >= 0) {
        fed[site.down[c]] = 1
      }
    }
    for (let c = 0; c < fed.length; c++) {
      if (site.river[c] === 0 || site.down[c] < 0 || fed[c] !== 0) {
        continue
      }
      const stops: Spot[] = [this.cellSpot(c)]
      for (let at = c, k = 0; site.down[at] >= 0 && site.river[at] !== 0 && k < fed.length; k++) {
        at = site.down[at]
        stops.push(this.cellSpot(at))
      }
      this.rivers.push(this.bend(stops))
    }
    for (const line of this.rivers) {
      this.soak(line)
    }
  }

  private cellSpot(c: number): Spot {
    const i = c % PATCH_COLS
    const j = Math.floor(c / PATCH_COLS)
    const h = hash32(this.seed, c + 77)
    const middle = i === PATCH_COLS >> 1 && j === PATCH_ROWS >> 1
    const x = MID_X + (i - (PATCH_COLS >> 1)) * CELL + ((h & 255) / 255 - 0.5) * CELL * 0.5
    const y = MID_Y + (j - (PATCH_ROWS >> 1)) * CELL + (((h >> 8) & 255) / 255 - 0.5) * CELL * 0.5
    /* Past the middle of the town, never through it. */
    return middle ? { x: MID_X + ((h & 1) === 0 ? -26 : 26), y: MID_Y + ((h & 2) === 0 ? -8 : 12) } : { x, y }
  }

  private bend(stops: readonly Spot[]): Spot[] {
    const out: Spot[] = []
    const at = (k: number): Spot => stops[clamp(k, 0, stops.length - 1)]
    for (let s = 0; s + 1 < stops.length; s++) {
      const [p, q, r, t] = [at(s - 1), at(s), at(s + 1), at(s + 2)]
      const steps = Math.max(2, Math.ceil(Math.hypot(r.x - q.x, r.y - q.y) / 2))
      for (let k = 0; k < steps; k++) {
        const u = k / steps
        const curve = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
        const x = curve(p.x, q.x, r.x, t.x)
        const y = curve(p.y, q.y, r.y, t.y)
        const wob = 20 * (this.noise.at(x / 30 + 60, y / 30) - 0.5)
        out.push({ x: x + wob, y: y + 14 * (this.noise.at(x / 30, y / 30 + 60) - 0.5) })
      }
    }
    return out
  }

  private soak(line: readonly Spot[]): void {
    const reach = Math.ceil(44 / GRID)
    line.forEach((p, k) => {
      const half = mix(RIVER_HALF[0], RIVER_HALF[1], k / Math.max(1, line.length - 1)) * smoothstep(-6, SPRING, k)
      const ci = Math.round((p.x + REACH_X) / GRID)
      const cj = Math.round((p.y + REACH_Y) / GRID)
      for (let j = Math.max(0, cj - reach); j <= Math.min(ROWS - 1, cj + reach); j++) {
        for (let i = Math.max(0, ci - reach); i <= Math.min(COLS - 1, ci + reach); i++) {
          const d = Math.hypot(i * GRID - REACH_X - p.x, j * GRID - REACH_Y - p.y) - half
          const o = j * COLS + i
          if (d < this.stream[o]) {
            this.stream[o] = d
          }
        }
      }
    })
  }
}
