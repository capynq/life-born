import { hash32 } from '../../../sim/rng'
import { FAMILY, PATCH_COLS, PATCH_ROWS, VIEW_H, VIEW_W, type CloserSite } from '../types'
import { BEND, CELL, GRID, KEEP, LEVEL, LEVEL_PLACED, REACH_FRONT, REACH_X, REACH_Y, RIVER_HALF, SANDY, SHELF, SHORE, SPRING, WEEDS, WOODED } from './landform.constants'
import { FORE } from './field'
import { clamp, mix, smoothstep, TableNoise } from './noise'
import { along, bends, OWN_GRAIN, waysTo, type Grain } from './round'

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

/* A node of the coarse grid, where its noise is read, and how much that counts. */
interface Node extends Spot {
  nx: number
  ny: number
  share: number
}

/* A place on a river, with how many of the cells it runs through lie behind it. */
interface Bank extends Spot {
  at: number
}

/* Where a land lies in its world, for one that has to go on into the next: every noise is then read at the world's own place, and what is asked of it is asked there. */
export interface Place {
  /* The world's own seed. */
  seed: number
  /* The world's place of the land's corner, in ground units, and the cell its middle lies in, counted as those places are. */
  x: number
  y: number
  col: number
  row: number
  /* The cells about it, `cols` wide and `rows` deep, with their numbers in the world and half the width of a river at each. */
  site: CloserSite
  cols: number
  rows: number
  id: Int32Array
  half: Float32Array
  /* So far it is once round the world, over and down. */
  around: { x: number; y: number }
  /* The places that are kept dry, each by how far it lies from the middle of the core. */
  keeps: readonly Spot[]
}

/* The shape of the land round a town, in ground units from the core's corner, read from the world's own cells: where water stands, how high the ground is, how wooded, sandy and cold it is, and how far the river runs. It never depends on the window or on the town, so a town and its fields can read it anywhere. */
export class Landform {
  readonly seed: number
  readonly noise: TableNoise
  /* Where the fine grain of a place is read: its own place, but for a land that goes once round its world. */
  readonly grain: Grain = OWN_GRAIN
  readonly shelf: boolean
  /* The floor of a sea under ice: no frost, no shore, weed for woods. */
  readonly deep: boolean
  /* Whether a river comes within reach of the town, and the lines the rivers run. */
  readonly rivers: Bank[][] = []
  /* The cells the shape is read from, and how many there are. */
  protected readonly around: CloserSite
  protected readonly cols: number
  protected readonly rows: number
  /* Where the coarse grid begins. */
  private readonly left: number
  private readonly back: number
  /* The middle of the core, and of the world's cell it lies in. */
  private readonly midX: number
  private readonly midY: number
  private readonly cellX: number
  private readonly cellY: number
  /* Those that are kept dry. */
  private readonly keeps: readonly Spot[]
  private readonly wet = new Float32Array(COLS * ROWS)
  private readonly high = new Float32Array(COLS * ROWS)
  private readonly stream = new Float32Array(COLS * ROWS).fill(FAR)
  private readonly tree = new Float32Array(COLS * ROWS)
  private readonly sand = new Float32Array(COLS * ROWS)
  private readonly chill = new Float32Array(COLS * ROWS)

  constructor(readonly site: CloserSite, readonly family: number, private readonly place: Place | null = null) {
    this.seed = place?.seed ?? hash32(site.key, 0x6c616e64)
    this.around = place?.site ?? site
    this.cols = place?.cols ?? PATCH_COLS
    this.rows = place?.rows ?? PATCH_ROWS
    const [x, y] = [place?.x ?? 0, place?.y ?? 0]
    this.left = Math.floor((x - REACH_X) / GRID) * GRID
    this.back = Math.floor((y - REACH_Y) / GRID) * GRID
    this.midX = x + MID_X
    this.midY = y + MID_Y
    this.keeps = (place?.keeps ?? [{ x: 0, y: 0 }]).map((k) => ({ x: this.midX + k.x, y: this.midY + k.y }))
    this.cellX = MID_X + (place?.col ?? 0) * CELL
    this.cellY = MID_Y + (place?.row ?? 0) * CELL
    this.noise = new TableNoise(this.seed)
    this.shelf = family === FAMILY.tidewright
    this.deep = family === FAMILY.deepglow
    this.layRivers()
    this.fill()
  }

  /* Over SHORE is water; the reading runs on into the deep and up the land. Its grain may be read at a place of its own, `u` and `v`. */
  water(x: number, y: number, u = x, v = y): number {
    return this.read(this.wet, x, y) + 0.05 * (this.noise.at(u / 9, v / 9) - 0.5) + 0.03 * (this.noise.at(u / 3.7, v / 3.7) - 0.5)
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
    const u = clamp((x - this.left) / GRID, 0, COLS - 1.001)
    const v = clamp((y - this.back) / GRID, 0, ROWS - 1.001)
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

  /* The cell of the world a place lies in, by its column and row among those about it. */
  protected cellAt(x: number, y: number): [number, number] {
    return [(x - this.cellX) / CELL + this.cols / 2 - 0.5, (y - this.cellY) / CELL + this.rows / 2 - 0.5]
  }

  private patch(field: ArrayLike<number>, x: number, y: number): number {
    const { cols } = this
    const u = clamp((x - this.cellX) / CELL + cols / 2 - 0.5, 0, cols - 1.001)
    const v = clamp((y - this.cellY) / CELL + this.rows / 2 - 0.5, 0, this.rows - 1.001)
    const i = Math.floor(u)
    const j = Math.floor(v)
    const fx = smoothstep(0, 1, u - i)
    const fy = smoothstep(0, 1, v - j)
    const o = j * cols + i
    const a = field[o]
    const b = field[o + 1]
    const c = field[o + cols]
    const d = field[o + cols + 1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }

  /* The same for what changes slowly over a land: each cell runs out over its neighbours, so no edge of a cell is to be seen. */
  private spread(field: ArrayLike<number>, x: number, y: number): number {
    const { cols, rows } = this
    const u = clamp((x - this.cellX) / CELL + cols / 2 - 0.5, 0, cols - 1)
    const v = clamp((y - this.cellY) / CELL + rows / 2 - 0.5, 0, rows - 1)
    const ci = Math.round(u)
    const cj = Math.round(v)
    const [s, t] = [u - ci, v - cj]
    let sum = 0
    for (let dj = -1; dj <= 1; dj++) {
      const wy = dj === 0 ? 0.75 - t * t : 0.5 * (0.5 + dj * t) ** 2
      const row = clamp(cj + dj, 0, rows - 1) * cols
      for (let di = -1; di <= 1; di++) {
        const wx = di === 0 ? 0.75 - s * s : 0.5 * (0.5 + di * s) ** 2
        sum += wx * wy * field[row + clamp(ci + di, 0, cols - 1)]
      }
    }
    return sum
  }

  private fill(): void {
    const { around: site, place } = this
    const n = site.biome.length
    const wooded = Float32Array.from({ length: n }, (_, k) => WOODED[site.biome[k]])
    const sandy = Float32Array.from({ length: n }, (_, k) => Math.max(site.sand[k], SANDY[site.biome[k]]))
    const deeps = Array.from({ length: ROWS }, (_, j) => waysTo(j * GRID + this.back, place?.around.y))
    const wides = Array.from({ length: COLS }, (_, i) => waysTo(i * GRID + this.left, place?.around.x))
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        for (const down of deeps[j]) {
          for (const over of wides[i]) {
            this.lay(j * COLS + i, { x: i * GRID + this.left, y: j * GRID + this.back, nx: over.at, ny: down.at, share: over.share * down.share }, wooded, sandy)
          }
        }
      }
    }
  }

  /* One node of the coarse grid, or a share of it, with its noise read at (nx, ny). */
  private lay(o: number, { x, y, nx, ny, share }: Node, wooded: Float32Array, sandy: Float32Array): void {
    const { around: site, noise } = this
    const warpX = x + BEND * (noise.fbm(nx / 88 + 3, ny / 88) - 0.5)
    const warpY = y + BEND * (noise.fbm(nx / 88, ny / 88 + 7) - 0.5)
    const off = this.keeps.reduce((least, k) => Math.min(least, Math.hypot(x - k.x, y - k.y)), Infinity)
    const wet = this.shelf ? this.shelfAt(warpX, warpY, nx, ny) : this.patch(site.water, warpX, warpY) + 0.62 * (noise.fbm(nx / 74 + 11, ny / 74) - 0.5) - 0.9 * (1 - smoothstep(KEEP * 0.4, KEEP * 1.7, off))
    this.wet[o] += share * wet
    this.high[o] += share * this.heightAt(nx, ny, warpX, warpY, off, wet, this.stream[o])
    this.tree[o] += share * (this.deep ? WEEDS : this.spread(wooded, warpX, warpY))
    this.sand[o] += share * this.spread(sandy, warpX, warpY)
    this.chill[o] += share * (this.deep ? 0 : this.spread(site.cold, warpX, warpY))
  }

  /* A shelf sea: low islands and bars where the water is shallowest, open water between. */
  private shelfAt(wx: number, wy: number, x: number, y: number): number {
    const bar = this.patch(this.around.shallow, wx, wy) * 0.3 + this.noise.fbm(x / 60 + 5, y / 60)
    return 1.02 - bar * 0.78
  }

  private heightAt(x: number, y: number, wx: number, wy: number, off: number, wet: number, stream: number): number {
    const { noise, around: site } = this
    const rough = this.shelf ? 0 : this.spread(site.rough, wx, wy) + 0.9 * (noise.fbm(x / 80 + 40, y / 80) - 0.5)
    const hills = smoothstep(0.2, 0.92, rough)
    const [from, to] = this.place === null ? LEVEL : LEVEL_PLACED
    const level = smoothstep(from, to, off)
    const roll = 7 * (noise.fbm(x / 66 + 20, y / 66 + 9) - 0.32) * mix(0.55, 1, level)
    const up = roll + hills * mix(0.22, 1, level) * (7 + 40 * noise.ridge(x / 92, y / 92))
    const shore = smoothstep(SHORE - 0.01, SHORE - 0.26, wet)
    const valley = smoothstep(2, 40, stream)
    return 1.4 + Math.max(0, up) * shore * mix(0.12, 1, valley)
  }

  /* The rivers run through the middles of the cells the world gives them, in one curve from the first to the last, bending as a river does. */
  private layRivers(): void {
    const { around: site, place } = this
    const fed = new Uint8Array(site.river.length)
    for (let c = 0; c < fed.length; c++) {
      if (site.river[c] !== 0 && site.down[c] >= 0) {
        fed[site.down[c]] = 1
      }
    }
    const halves: (readonly number[] | null)[] = []
    for (let c = 0; c < fed.length; c++) {
      if (site.river[c] === 0 || site.down[c] < 0 || fed[c] !== 0) {
        continue
      }
      const cells = [c]
      for (let at = c, k = 0; site.down[at] >= 0 && site.river[at] !== 0 && k < fed.length; k++) {
        at = site.down[at]
        cells.push(at)
      }
      this.rivers.push(this.bend(cells.map((k) => this.cellSpot(k))))
      halves.push(place === null ? null : cells.map((k) => place.half[k]))
    }
    this.rivers.forEach((line, k) => this.soak(line, halves[k]))
  }

  private cellSpot(c: number): Spot {
    const { cols, rows, place } = this
    const i = c % cols
    const j = Math.floor(c / cols)
    const h = hash32(this.seed, (place?.id[c] ?? c) + 77)
    const middle = place === null && i === cols >> 1 && j === rows >> 1
    const x = this.cellX + (i - (cols >> 1)) * CELL + ((h & 255) / 255 - 0.5) * CELL * 0.5
    const y = this.cellY + (j - (rows >> 1)) * CELL + (((h >> 8) & 255) / 255 - 0.5) * CELL * 0.5
    /* Past the middle of the town, never through it. */
    return middle ? { x: MID_X + ((h & 1) === 0 ? -26 : 26), y: MID_Y + ((h & 2) === 0 ? -8 : 12) } : { x, y }
  }

  private bend(stops: readonly Spot[]): Bank[] {
    const out: Bank[] = []
    const at = (k: number): Spot => stops[clamp(k, 0, stops.length - 1)]
    for (let s = 0; s + 1 < stops.length; s++) {
      const [p, q, r, t] = [at(s - 1), at(s), at(s + 1), at(s + 2)]
      const steps = Math.max(2, Math.ceil(Math.hypot(r.x - q.x, r.y - q.y) / 2))
      for (let k = 0; k < steps; k++) {
        const u = k / steps
        const curve = (a: number, b: number, c: number, d: number): number => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
        const x = curve(p.x, q.x, r.x, t.x)
        const y = curve(p.y, q.y, r.y, t.y)
        const wob = 20 * (bends(this.noise, { x, y }, this.place?.around, 60, 0) - 0.5)
        out.push({ x: x + wob, y: y + 14 * (bends(this.noise, { x, y }, this.place?.around, 0, 60) - 0.5), at: s + u })
      }
    }
    return out
  }

  /* `halves`: half its width at each of the cells it runs through; else it only grows from its spring to its mouth. */
  private soak(line: readonly Bank[], halves: readonly number[] | null): void {
    const reach = Math.ceil(44 / GRID)
    const { left, back } = this
    line.forEach((p, k) => {
      const half = halves === null ? mix(RIVER_HALF[0], RIVER_HALF[1], k / Math.max(1, line.length - 1)) * smoothstep(-6, SPRING, k) : along(halves, p.at)
      const ci = Math.round((p.x - left) / GRID)
      const cj = Math.round((p.y - back) / GRID)
      for (let j = Math.max(0, cj - reach); j <= Math.min(ROWS - 1, cj + reach); j++) {
        for (let i = Math.max(0, ci - reach); i <= Math.min(COLS - 1, ci + reach); i++) {
          const d = Math.hypot(i * GRID + left - p.x, j * GRID + back - p.y) - half
          const o = j * COLS + i
          if (d < this.stream[o]) {
            this.stream[o] = d
          }
        }
      }
    })
  }
}
