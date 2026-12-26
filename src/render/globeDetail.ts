import { RIVER_SHADE } from '../surface/biomes'
import { ValueNoise3 } from '../surface/noise'
import type { PaintLayer } from '../surface/overlay'
import { TERRAIN } from '../surface/terrain'
import type { Climate, Surface } from '../surface/types'
import { bayer } from './dither'
import { landOf } from './relief/landCodes'

export const DETAIL_SLICE_ROWS = 64
export const DETAIL_WIDTHS: readonly number[] = [256, 512, 1024]

const TAU = 2 * Math.PI
const WARP_CELLS = 0.4
const WARP_GRID_COLS = 256
const WARP_GRID_ROWS = 128
const WARP_OCTAVES = 3
const WARP_GAIN = 2.5
const NOISE_SALT_X = 0x6c0b3e5d
const NOISE_SALT_Y = 0x1f83d9ab
const NO_PAINT: readonly PaintLayer[] = []
const CELL_MAPS_KEPT = 6
const CELL_SLICE_ROWS = 16
/* Texel to cell maps by seed, grid and width: the warp is the seed's alone, so a new climate of the same world reuses its map. */
const cellMaps = new Map<string, Uint16Array>()

export interface DetailMap {
  readonly width: number
  readonly height: number
  readonly code: Uint8Array
}

interface Bake {
  readonly width: number
  readonly height: number
  readonly code: Uint8Array
  readonly colBase: Int32Array
  readonly colFrac: Float64Array
  readonly colGrid0: Int32Array
  readonly colGrid1: Int32Array
  readonly colGridT: Float64Array
  readonly rowBase: Int32Array
  readonly rowFrac: Float64Array
  readonly rowGrid0: Int32Array
  readonly rowGrid1: Int32Array
  readonly rowGridT: Float64Array
  row: number
}

export function detailWidthFor(radiusPx: number): number {
  if (radiusPx < 28) {
    return 0
  }
  if (radiusPx < 56) {
    return 256
  }
  if (radiusPx < 112) {
    return 512
  }
  return 1024
}

export function paintedCode(paint: readonly PaintLayer[], cell: number, base: number, x: number, y: number): number {
  let code = base
  for (const layer of paint) {
    const painted = layer.code[cell]
    if (!(painted > 0)) {
      continue
    }
    const cover = layer.cover === undefined ? 1 : layer.cover[cell]
    if (cover > bayer(x, y)) {
      code = painted - 1
    }
  }
  return code
}

/* Each cell's shade as the globe paints its ground. A world part way through a change reads its plain shades, since its materials bring their own colours. */
export function cellCodesFor(surface: Surface, climate?: Climate): Uint8Array {
  const count = surface.cols * surface.rows
  const out = new Uint8Array(count)
  const shade = climate === undefined ? surface.terrain : landOf(climate)
  const river = climate?.river
  for (let cell = 0; cell < count; cell++) {
    let code = shade[cell]
    if (climate !== undefined && surface.terrain[cell] === TERRAIN.scar) {
      code = TERRAIN.scar
    }
    if (river !== undefined && river[cell] >= 1) {
      code = RIVER_SHADE
    }
    out[cell] = code
  }
  return out
}

export class GlobeDetail {
  private readonly cols: number
  private readonly rows: number
  private readonly freq: number
  readonly seedKey: number
  private readonly noiseX: ValueNoise3
  private readonly noiseY: ValueNoise3
  private readonly cellCode: Uint8Array
  private warpX: Float32Array | null = null
  private warpY: Float32Array | null = null
  private ready: DetailMap
  private baking: Bake | null = null
  private target = 0
  private fresh: number
  private stale = false
  private paint: readonly PaintLayer[] = NO_PAINT
  private paintVersion = -1
  private surface: Surface
  private climate: Climate | undefined
  private readySurface: Surface
  private readyFrom: Climate | undefined
  private warmed = false
  private cellBuild: { key: string; bake: Bake; out: Uint16Array } | null = null

  constructor(surface: Surface, climate?: Climate, warm?: GlobeDetail) {
    this.cols = surface.cols
    this.rows = surface.rows
    this.freq = surface.cols / TAU
    this.seedKey = surface.seed
    this.noiseX = new ValueNoise3(surface.seed ^ NOISE_SALT_X)
    this.noiseY = new ValueNoise3(surface.seed ^ NOISE_SALT_Y)
    this.cellCode = cellCodesFor(surface, climate)
    this.surface = surface
    this.climate = climate
    if (warm !== undefined && warm.seedKey === surface.seed) {
      this.warpX = warm.warpX
      this.warpY = warm.warpY
      this.ready = warm.ready
      this.readySurface = warm.readySurface
      this.readyFrom = warm.readyFrom
      this.warmed = true
      this.stale = true
      this.fresh = 0
    } else {
      this.ready = { width: this.cols, height: this.rows, code: this.cellCode }
      this.readySurface = surface
      this.readyFrom = climate
      this.fresh = this.cols
    }
  }

  get best(): DetailMap {
    return this.ready
  }

  /* The climate the best map's codes were baked from: while a warm detail still shows the previous map, its ramps are the ones that paint it. */
  get bestClimate(): Climate | undefined {
    return this.readyFrom
  }

  /* The surface that belongs to `bestClimate`: a world part way through a change has both or neither from its new state. */
  get bestSurface(): Surface {
    return this.readySurface
  }

  /* A new state of the world that paints the very same cells: what is baked, or baking, for the old one is the new one's. */
  adopt(surface: Surface, climate: Climate | undefined): void {
    if (this.readySurface === this.surface && this.readyFrom === this.climate) {
      this.readySurface = surface
      this.readyFrom = climate
    }
    this.surface = surface
    this.climate = climate
  }

  /* Whether the best map is still the one a previous climate left while this one bakes. */
  get showingStale(): boolean {
    return this.stale
  }

  setPaint(layers: readonly PaintLayer[], version: number): void {
    if (layers === this.paint && version === this.paintVersion) {
      return
    }
    const wasEmpty = this.paint.length === 0
    this.paint = layers
    this.paintVersion = version
    if (wasEmpty && layers.length === 0) {
      return
    }
    this.baking = null
    this.fresh = 0
    if (this.ready.width === this.cols) {
      this.takeCells()
      this.fresh = 0
    } else {
      this.stale = true
    }
  }

  get pending(): boolean {
    return this.baking !== null || this.target > this.fresh
  }

  get bakingWidth(): number {
    return this.baking === null ? 0 : this.baking.width
  }

  /* The finest level wanted. With none wanted (0: a cloud deck, a small globe) no bake will ever replace the map a previous state left, so its own cells stand at once. */
  request(width: number): void {
    if (width > this.target) {
      this.target = width
    } else if (this.target === 0 && this.stale) {
      this.takeCells()
    }
  }

  private takeCells(): void {
    this.ready = { width: this.cols, height: this.rows, code: this.canonicalCodes() }
    this.readySurface = this.surface
    this.readyFrom = this.climate
    this.fresh = this.cols
    this.stale = false
  }

  step(rows: number = DETAIL_SLICE_ROWS): boolean {
    if (this.baking === null) {
      const width = this.stale && this.warmed ? finestUpTo(this.fresh, this.target) : DETAIL_WIDTHS.find((w) => w > this.fresh && w <= this.target)
      if (width === undefined) {
        return false
      }
      this.ensureWarp()
      this.baking = this.startBake(width)
    }
    const bake = this.baking
    const end = Math.min(bake.height, bake.row + rows)
    for (let y = bake.row; y < end; y++) {
      this.bakeRow(bake, y)
    }
    bake.row = end
    if (end >= bake.height) {
      this.fresh = bake.width
      if (!this.stale || bake.width >= this.ready.width || (this.warmed && bake.width >= this.target)) {
        this.ready = { width: bake.width, height: bake.height, code: bake.code }
        this.readySurface = this.surface
        this.readyFrom = this.climate
        this.stale = false
      }
      this.baking = null
    }
    return this.pending
  }

  bakeAll(): DetailMap {
    while (this.step()) {
      continue
    }
    return this.ready
  }

  /* The cell each texel of a level reads, by the same warp the bake applies, so a layer painted by cell (the home world's countries) follows the coast the bake drew. Built a slice of rows per ask (null until done, and at cell resolution), then kept per world and width across climates. */
  cellsAt(width: number): Uint16Array | null {
    if (width <= this.cols) {
      return null
    }
    const key = `${this.seedKey}:${this.cols}:${this.rows}:${width}`
    const map = cellMaps.get(key)
    if (map !== undefined) {
      return map
    }
    if (this.cellBuild === null || this.cellBuild.key !== key) {
      this.ensureWarp()
      const bake = this.startBake(width)
      this.cellBuild = { key, bake, out: new Uint16Array(width * bake.height) }
    }
    const build = this.cellBuild
    const end = Math.min(build.bake.height, build.bake.row + CELL_SLICE_ROWS)
    for (let y = build.bake.row; y < end; y++) {
      this.cellRow(build.bake, y, build.out)
    }
    build.bake.row = end
    if (end < build.bake.height) {
      return null
    }
    this.cellBuild = null
    if (cellMaps.size >= CELL_MAPS_KEPT) {
      const oldest = cellMaps.keys().next().value
      if (oldest !== undefined) {
        cellMaps.delete(oldest)
      }
    }
    cellMaps.set(key, build.out)
    return build.out
  }

  private cellRow(bake: Bake, y: number, out: Uint16Array): void {
    const width = bake.width
    const cols = this.cols
    const rows = this.rows
    const warpX = this.warpX as Float32Array
    const warpY = this.warpY as Float32Array
    const ry = bake.rowBase[y]
    const fy = bake.rowFrac[y]
    for (let x = 0; x < width; x++) {
      const cx = bake.colBase[x]
      const fx = bake.colFrac[x]
      let col = cx
      if (fx >= 0.5 + WARP_CELLS) {
        col = cx + 1
      } else if (fx >= 0.5 - WARP_CELLS) {
        col = fx + WARP_CELLS * bilerp(warpX, bake.colGrid0[x], bake.colGrid1[x], bake.colGridT[x], bake.rowGrid0[y], bake.rowGrid1[y], bake.rowGridT[y]) >= 0.5 ? cx + 1 : cx
      }
      let row = ry
      if (fy >= 0.5 + WARP_CELLS) {
        row = ry + 1
      } else if (fy >= 0.5 - WARP_CELLS) {
        row = fy + WARP_CELLS * bilerp(warpY, bake.colGrid0[x], bake.colGrid1[x], bake.colGridT[x], bake.rowGrid0[y], bake.rowGrid1[y], bake.rowGridT[y]) >= 0.5 ? ry + 1 : ry
      }
      const clampRow = row < 0 ? 0 : row >= rows ? rows - 1 : row
      out[y * width + x] = clampRow * cols + (((col % cols) + cols) % cols)
    }
  }

  private canonicalCodes(): Uint8Array {
    if (this.paint.length === 0) {
      return this.cellCode
    }
    const out = Uint8Array.from(this.cellCode)
    for (let cell = 0; cell < out.length; cell++) {
      out[cell] = paintedCode(this.paint, cell, this.cellCode[cell], cell % this.cols, Math.floor(cell / this.cols))
    }
    return out
  }

  private ensureWarp(): void {
    if (this.warpX !== null && this.warpY !== null) {
      return
    }
    const gw = WARP_GRID_COLS
    const gh = WARP_GRID_ROWS
    const wx = new Float32Array(gw * gh)
    const wy = new Float32Array(gw * gh)
    for (let j = 0; j < gh; j++) {
      const lat = Math.PI / 2 - ((j + 0.5) * Math.PI) / gh
      const cl = Math.cos(lat)
      const dy = Math.sin(lat) * this.freq
      for (let i = 0; i < gw; i++) {
        const lon = -Math.PI + ((i + 0.5) * TAU) / gw
        const dx = cl * Math.cos(lon) * this.freq
        const dz = cl * Math.sin(lon) * this.freq
        wx[j * gw + i] = warpValue(this.noiseX.fbm(dx, dy, dz, WARP_OCTAVES))
        wy[j * gw + i] = warpValue(this.noiseY.fbm(dx, dy, dz, WARP_OCTAVES))
      }
    }
    this.warpX = wx
    this.warpY = wy
  }

  private startBake(width: number): Bake {
    const height = width / 2
    const colBase = new Int32Array(width)
    const colFrac = new Float64Array(width)
    const colGrid0 = new Int32Array(width)
    const colGrid1 = new Int32Array(width)
    const colGridT = new Float64Array(width)
    for (let x = 0; x < width; x++) {
      const fx = ((x + 0.5) / width) * this.cols - 0.5
      const base = Math.floor(fx)
      colBase[x] = base
      colFrac[x] = fx - base
      const gx = ((x + 0.5) / width) * WARP_GRID_COLS - 0.5
      const g0 = Math.floor(gx)
      colGrid0[x] = ((g0 % WARP_GRID_COLS) + WARP_GRID_COLS) % WARP_GRID_COLS
      colGrid1[x] = (colGrid0[x] + 1) % WARP_GRID_COLS
      colGridT[x] = gx - g0
    }
    const rowBase = new Int32Array(height)
    const rowFrac = new Float64Array(height)
    const rowGrid0 = new Int32Array(height)
    const rowGrid1 = new Int32Array(height)
    const rowGridT = new Float64Array(height)
    for (let y = 0; y < height; y++) {
      const fy = ((y + 0.5) / height) * this.rows - 0.5
      const base = Math.floor(fy)
      rowBase[y] = base
      rowFrac[y] = fy - base
      const gy = ((y + 0.5) / height) * WARP_GRID_ROWS - 0.5
      const h0 = Math.floor(gy)
      rowGrid0[y] = h0 < 0 ? 0 : h0 >= WARP_GRID_ROWS ? WARP_GRID_ROWS - 1 : h0
      const h1 = h0 + 1
      rowGrid1[y] = h1 < 0 ? 0 : h1 >= WARP_GRID_ROWS ? WARP_GRID_ROWS - 1 : h1
      rowGridT[y] = gy - h0
    }
    return {
      width,
      height,
      code: new Uint8Array(width * height),
      colBase,
      colFrac,
      colGrid0,
      colGrid1,
      colGridT,
      rowBase,
      rowFrac,
      rowGrid0,
      rowGrid1,
      rowGridT,
      row: 0,
    }
  }

  private bakeRow(bake: Bake, y: number): void {
    const width = bake.width
    const cols = this.cols
    const rows = this.rows
    const ry = bake.rowBase[y]
    const fy = bake.rowFrac[y]
    const gr0 = bake.rowGrid0[y]
    const gr1 = bake.rowGrid1[y]
    const grt = bake.rowGridT[y]
    const warpX = this.warpX as Float32Array
    const warpY = this.warpY as Float32Array
    const out = bake.code
    const cellCode = this.cellCode
    const paint = this.paint
    const hasPaint = paint.length > 0
    for (let x = 0; x < width; x++) {
      const cx = bake.colBase[x]
      const fx = bake.colFrac[x]
      const gc0 = bake.colGrid0[x]
      const gc1 = bake.colGrid1[x]
      const gct = bake.colGridT[x]
      let col = cx
      if (fx >= 0.5 + WARP_CELLS) {
        col = cx + 1
      } else if (fx >= 0.5 - WARP_CELLS) {
        col = fx + WARP_CELLS * bilerp(warpX, gc0, gc1, gct, gr0, gr1, grt) >= 0.5 ? cx + 1 : cx
      }
      let row = ry
      if (fy >= 0.5 + WARP_CELLS) {
        row = ry + 1
      } else if (fy >= 0.5 - WARP_CELLS) {
        row = fy + WARP_CELLS * bilerp(warpY, gc0, gc1, gct, gr0, gr1, grt) >= 0.5 ? ry + 1 : ry
      }
      const wrapCol = ((col % cols) + cols) % cols
      const clampRow = row < 0 ? 0 : row >= rows ? rows - 1 : row
      const cell = clampRow * cols + wrapCol
      out[y * width + x] = hasPaint ? paintedCode(paint, cell, cellCode[cell], x, y) : cellCode[cell]
    }
  }
}

/* A warm detail bakes straight at the level it is asked for: a coarser level would not replace the map it shows. */
function finestUpTo(fresh: number, target: number): number | undefined {
  let best: number | undefined
  for (const w of DETAIL_WIDTHS) {
    if (w > fresh && w <= target) {
      best = w
    }
  }
  return best
}

function warpValue(raw: number): number {
  const scaled = raw * WARP_GAIN
  return scaled < -1 ? -1 : scaled > 1 ? 1 : scaled
}

function bilerp(grid: Float32Array, c0: number, c1: number, tc: number, r0: number, r1: number, tr: number): number {
  const top = grid[r0 * WARP_GRID_COLS + c0] * (1 - tc) + grid[r0 * WARP_GRID_COLS + c1] * tc
  const bottom = grid[r1 * WARP_GRID_COLS + c0] * (1 - tc) + grid[r1 * WARP_GRID_COLS + c1] * tc
  return top * (1 - tr) + bottom * tr
}
