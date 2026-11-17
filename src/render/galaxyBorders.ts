import type { Camera } from './camera'
import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { MIN_MEMBERS } from '../galaxies/cluster'
import { GalaxyFrame, type Anchor, type FrameBodies, type GalaxyTrack } from '../galaxies/membership'
import type { Galaxy } from '../galaxies/tracker'

export const R_MIN_PX = 6
export const LINK_RADIUS_FACTOR = 1
export const CONTOUR_THRESHOLD = 0.2
export const GRID_SPAN = 60
export const GRID_CAP = 64
export const MIN_CELL_PX = 2
const MIN_KERNEL_CELLS = 1.5
const FILL_VALUE = 1
const BORDER_COLOUR = C.teal
const SELECTED_COLOUR = C.cyan
const SEG_CAP = GRID_CAP * GRID_CAP * 2

export interface BorderStat {
  uid: number
  members: number
  mapped: number
  weightSum: number
  radiusPx: number
  cells: number
  contours: number
  perimeterPx: number
  pixelsDrawn: number
}

const CASES: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 3]],
  [[0, 1]],
  [[1, 3]],
  [[1, 2]],
  [],
  [[0, 2]],
  [[2, 3]],
  [[2, 3]],
  [[0, 2]],
  [],
  [[1, 2]],
  [[1, 3]],
  [[0, 1]],
  [[0, 3]],
  [],
]

const edgeX = new Float64Array(4)
const edgeY = new Float64Array(4)
const edgeKey = new Int32Array(4)

export function splatKernels(
  field: Float32Array,
  w: number,
  h: number,
  gx: Float64Array,
  gy: Float64Array,
  weight: Float64Array,
  n: number,
  radiusCells: number,
): void {
  const rc = Math.max(MIN_KERNEL_CELLS, radiusCells)
  const rc2 = rc * rc
  for (let k = 0; k < n; k++) {
    const cx = gx[k]
    const cy = gy[k]
    const wt = weight[k]
    const i0 = Math.max(0, Math.ceil(cx - rc))
    const i1 = Math.min(w - 1, Math.floor(cx + rc))
    const j0 = Math.max(0, Math.ceil(cy - rc))
    const j1 = Math.min(h - 1, Math.floor(cy + rc))
    for (let j = j0; j <= j1; j++) {
      const dy = j - cy
      for (let i = i0; i <= i1; i++) {
        const dx = i - cx
        const t = (dx * dx + dy * dy) / rc2
        if (t < 1) {
          const q = 1 - t
          field[j * w + i] += wt * q * q
        }
      }
    }
  }
}

export function marchSquares(
  field: Float32Array,
  w: number,
  h: number,
  threshold: number,
  segs: Float64Array,
  keys: Int32Array,
): number {
  let count = 0
  for (let j = 0; j < h - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const p = j * w + i
      const a = field[p]
      const b = field[p + 1]
      const c = field[p + w + 1]
      const d = field[p + w]
      const code = (a > threshold ? 1 : 0) | (b > threshold ? 2 : 0) | (c > threshold ? 4 : 0) | (d > threshold ? 8 : 0)
      if (code === 0 || code === 15) {
        continue
      }
      edgeX[0] = i + (threshold - a) / (b - a)
      edgeY[0] = j
      edgeKey[0] = 2 * p
      edgeX[1] = i + 1
      edgeY[1] = j + (threshold - b) / (c - b)
      edgeKey[1] = 2 * (p + 1) + 1
      edgeX[2] = i + (threshold - d) / (c - d)
      edgeY[2] = j + 1
      edgeKey[2] = 2 * (p + w)
      edgeX[3] = i
      edgeY[3] = j + (threshold - a) / (d - a)
      edgeKey[3] = 2 * p + 1
      let pairs: readonly (readonly [number, number])[] = CASES[code]
      if (code === 5 || code === 10) {
        const centre = (a + b + c + d) / 4 > threshold
        const separate = (code === 5) === centre
        pairs = separate ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]]
      }
      for (const [e, f] of pairs) {
        segs[4 * count] = edgeX[e]
        segs[4 * count + 1] = edgeY[e]
        segs[4 * count + 2] = edgeX[f]
        segs[4 * count + 3] = edgeY[f]
        keys[2 * count] = edgeKey[e]
        keys[2 * count + 1] = edgeKey[f]
        count++
      }
    }
  }
  return count
}

function blockSolidAround(pixels: Uint8Array, w: number, bx: number, by: number, x: number, y: number, index: number): boolean {
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const px = bx + i
      const py = by + j
      if (px === x && py === y) {
        continue
      }
      if (pixels[py * w + px] !== index) {
        return false
      }
    }
  }
  return true
}

function completesBlock(pixels: Uint8Array, w: number, h: number, x: number, y: number, index: number): boolean {
  for (let oy = -1; oy <= 0; oy++) {
    for (let ox = -1; ox <= 0; ox++) {
      const bx = x + ox
      const by = y + oy
      if (bx < 0 || by < 0 || bx + 1 >= w || by + 1 >= h) {
        continue
      }
      if (blockSolidAround(pixels, w, bx, by, x, y, index)) {
        return true
      }
    }
  }
  return false
}

function plotLine(
  fb: Framebuffer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  index: number,
  fade: number,
): number {
  let written = 0
  let x = Math.round(x0)
  let y = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - x)
  const dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1
  const sy = y < ty ? 1 : -1
  const w = fb.width
  const h = fb.height
  const pixels = fb.pixels
  let err = dx + dy
  for (;;) {
    if (x >= 0 && y >= 0 && x < w && y < h && (fade >= 1 || fade > bayer(x, y))) {
      if (!completesBlock(pixels, w, h, x, y, index)) {
        pixels[y * w + x] = index
        written++
      }
    }
    if (x === tx && y === ty) {
      break
    }
    const e2 = 2 * err
    if (e2 >= dy) {
      err += dy
      x += sx
    }
    if (e2 <= dx) {
      err += dx
      y += sy
    }
  }
  return written
}

function countLoops(keys: Int32Array, count: number, parent: Int32Array): number {
  const first = new Map<number, number>()
  for (let s = 0; s < count; s++) {
    parent[s] = s
  }
  const find = (s: number): number => {
    let r = s
    while (parent[r] !== r) {
      r = parent[r]
    }
    return r
  }
  for (let s = 0; s < count; s++) {
    for (const k of [keys[2 * s], keys[2 * s + 1]]) {
      const other = first.get(k)
      if (other === undefined) {
        first.set(k, s)
      } else {
        parent[find(s)] = find(other)
      }
    }
  }
  let roots = 0
  for (let s = 0; s < count; s++) {
    if (find(s) === s) {
      roots++
    }
  }
  return roots
}

interface RegionScratch {
  labels: Int32Array
  stack: Int32Array
  mass: Float64Array
  reached: Uint8Array
}

function isolateRegion(
  field: Float32Array,
  w: number,
  h: number,
  threshold: number,
  gx: Float64Array,
  gy: Float64Array,
  weight: Float64Array,
  n: number,
  scratch: RegionScratch,
): boolean {
  const { labels, stack, mass, reached } = scratch
  const cells = w * h
  labels.fill(0, 0, cells)
  let components = 0
  for (let p = 0; p < cells; p++) {
    if (field[p] <= threshold || labels[p] !== 0) {
      continue
    }
    components++
    labels[p] = components
    let top = 0
    stack[top++] = p
    while (top > 0) {
      const q = stack[--top]
      const x = q % w
      if (x > 0 && field[q - 1] > threshold && labels[q - 1] === 0) {
        labels[q - 1] = components
        stack[top++] = q - 1
      }
      if (x < w - 1 && field[q + 1] > threshold && labels[q + 1] === 0) {
        labels[q + 1] = components
        stack[top++] = q + 1
      }
      if (q >= w && field[q - w] > threshold && labels[q - w] === 0) {
        labels[q - w] = components
        stack[top++] = q - w
      }
      if (q + w < cells && field[q + w] > threshold && labels[q + w] === 0) {
        labels[q + w] = components
        stack[top++] = q + w
      }
    }
  }
  if (components === 0) {
    return false
  }
  mass.fill(0, 0, components + 1)
  for (let k = 0; k < n; k++) {
    const i = Math.min(w - 1, Math.max(0, Math.round(gx[k])))
    const j = Math.min(h - 1, Math.max(0, Math.round(gy[k])))
    const lab = labels[j * w + i]
    if (lab > 0) {
      mass[lab] += weight[k]
    }
  }
  let keep = 1
  for (let c = 2; c <= components; c++) {
    if (mass[c] > mass[keep]) {
      keep = c
    }
  }
  for (let p = 0; p < cells; p++) {
    if (labels[p] > 0 && labels[p] !== keep) {
      field[p] = 0
    }
  }
  reached.fill(0, 0, cells)
  let top = 0
  for (let p = 0; p < cells; p++) {
    const x = p % w
    const y = (p - x) / w
    if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && field[p] <= threshold) {
      reached[p] = 1
      stack[top++] = p
    }
  }
  while (top > 0) {
    const q = stack[--top]
    const x = q % w
    if (x > 0 && !reached[q - 1] && field[q - 1] <= threshold) {
      reached[q - 1] = 1
      stack[top++] = q - 1
    }
    if (x < w - 1 && !reached[q + 1] && field[q + 1] <= threshold) {
      reached[q + 1] = 1
      stack[top++] = q + 1
    }
    if (q >= w && !reached[q - w] && field[q - w] <= threshold) {
      reached[q - w] = 1
      stack[top++] = q - w
    }
    if (q + w < cells && !reached[q + w] && field[q + w] <= threshold) {
      reached[q + w] = 1
      stack[top++] = q + w
    }
  }
  for (let p = 0; p < cells; p++) {
    if (field[p] <= threshold && !reached[p]) {
      field[p] = FILL_VALUE
    }
  }
  return true
}

function grow(array: Float64Array<ArrayBuffer>, n: number): Float64Array<ArrayBuffer> {
  return array.length >= n ? array : new Float64Array(Math.max(n, array.length * 2))
}

export class GalaxyBorders {
  private readonly frame = new GalaxyFrame()
  private readonly field = new Float32Array(GRID_CAP * GRID_CAP)
  private readonly segs = new Float64Array(SEG_CAP * 4)
  private readonly keys = new Int32Array(SEG_CAP * 2)
  private screenX = new Float64Array(0)
  private screenY = new Float64Array(0)
  private linkWorld = 0
  private highlight: number | null = null
  private readonly parent = new Int32Array(SEG_CAP)
  private readonly region: RegionScratch = {
    labels: new Int32Array(GRID_CAP * GRID_CAP),
    stack: new Int32Array(GRID_CAP * GRID_CAP),
    mass: new Float64Array(GRID_CAP * GRID_CAP + 1),
    reached: new Uint8Array(GRID_CAP * GRID_CAP),
  }
  private readonly stats: BorderStat[] = []
  statsEnabled = false

  lastStats(): readonly BorderStat[] {
    return this.stats
  }

  update(view: FrameBodies, galaxies: readonly Galaxy[], linkWorld: number, nowMs: number, highlight: number | null): void {
    this.frame.update(view, galaxies, nowMs)
    this.linkWorld = linkWorld
    this.highlight = highlight
  }

  anchorOf(uid: number): Anchor | undefined {
    return this.frame.anchorOf(uid)
  }

  draw(fb: Framebuffer, camera: Camera, fade: number): void {
    this.stats.length = 0
    if (fade <= 0) {
      return
    }
    const radius = Math.max(R_MIN_PX, this.linkWorld * camera.zoom * LINK_RADIUS_FACTOR)
    for (const track of this.frame.drawn) {
      if (track.galaxyCount < MIN_MEMBERS) {
        continue
      }
      this.drawTrack(fb, camera, track, fade, radius)
    }
  }

  private drawTrack(fb: Framebuffer, camera: Camera, track: GalaxyTrack, fade: number, radius: number): void {
    const n = track.n
    this.screenX = grow(this.screenX, n)
    this.screenY = grow(this.screenY, n)
    const sx = this.screenX
    const sy = this.screenY
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (let k = 0; k < n; k++) {
      const x = camera.worldToScreenX(track.px[k])
      const y = camera.worldToScreenY(track.py[k])
      sx[k] = x
      sy[k] = y
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
    if (maxX + radius < 0 || minX - radius > camera.viewW || maxY + radius < 0 || minY - radius > camera.viewH) {
      return
    }
    const extent = Math.max(maxX - minX, maxY - minY) + 2 * radius
    const cell = Math.max(MIN_CELL_PX, Math.ceil(extent / GRID_SPAN))
    const x0 = minX - radius - cell
    const y0 = minY - radius - cell
    const w = Math.ceil((maxX - minX + 2 * radius + 2 * cell) / cell) + 1
    const h = Math.ceil((maxY - minY + 2 * radius + 2 * cell) / cell) + 1
    for (let k = 0; k < n; k++) {
      sx[k] = (sx[k] - x0) / cell
      sy[k] = (sy[k] - y0) / cell
    }
    this.field.fill(0, 0, w * h)
    splatKernels(this.field, w, h, sx, sy, track.pw, n, radius / cell)
    const isolated = isolateRegion(this.field, w, h, CONTOUR_THRESHOLD, sx, sy, track.pw, n, this.region)
    const count = isolated ? marchSquares(this.field, w, h, CONTOUR_THRESHOLD, this.segs, this.keys) : 0
    const segs = this.segs
    let perimeter = 0
    for (let s = 0; s < count; s++) {
      perimeter += cell * Math.hypot(segs[4 * s + 2] - segs[4 * s], segs[4 * s + 3] - segs[4 * s + 1])
    }
    const colour = track.uid === this.highlight ? SELECTED_COLOUR : BORDER_COLOUR
    let drawn = 0
    for (let s = 0; s < count; s++) {
      drawn += plotLine(
        fb,
        x0 + segs[4 * s] * cell,
        y0 + segs[4 * s + 1] * cell,
        x0 + segs[4 * s + 2] * cell,
        y0 + segs[4 * s + 3] * cell,
        colour,
        fade,
      )
    }
    if (this.statsEnabled) {
      let weightSum = 0
      for (let k = 0; k < n; k++) {
        weightSum += track.pw[k]
      }
      this.stats.push({
        uid: track.uid,
        members: track.slots.size,
        mapped: n,
        weightSum,
        radiusPx: radius,
        cells: w * h,
        contours: countLoops(this.keys, count, this.parent),
        perimeterPx: perimeter,
        pixelsDrawn: drawn,
      })
    }
  }
}
