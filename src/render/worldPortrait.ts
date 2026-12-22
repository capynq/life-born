import type { Surface } from '../surface/types'
import type { Framebuffer } from './framebuffer'
import { DEFAULT_TILT, globeLightInto, TAU, type GlobeLight, type GlobeOptions } from './globe'
import type { WorldPaintSource } from './worldGlobe'
import { drawWorldMarks, type MarkGrid, type Projected } from './worldMarks'
import { COAST_R, paintWorld } from './worldPaint'
import { notePaintCost, WORLD_PAINT_COST } from './worldInk'
import { drawWarMarks, paintWarBand } from './worldWarPaint'

/* A home world's view on a small globe drawn by drawGlobe (LB-124 W4): the card's portrait. The same paint and marks as the close-up, on drawGlobe's own pixel to cell mapping, and the reverse of it for the hover (which cell is under the pointer). */
const BORDER_R = 12
const FRONT_Z = 0.08
const LIGHT: GlobeLight = { x: 0, y: 0, z: 0 }

export class WorldPortraitLayer {
  private cell = new Int32Array(0)
  private lit = new Float32Array(0)
  private owner = new Uint8Array(0)

  private ensure(n: number): void {
    if (this.cell.length < n) {
      this.cell = new Int32Array(n)
      this.lit = new Float32Array(n)
      this.owner = new Uint8Array(n)
    }
  }

  apply(fb: Framebuffer, cx: number, cy: number, R: number, surface: Surface, opts: GlobeOptions, src: WorldPaintSource): void {
    if (src.view === 'natural' || surface.cols !== src.map.land.cols || surface.rows !== src.map.land.rows) {
      return
    }
    const t0 = performance.now()
    const W = fb.width
    this.ensure(W * fb.height)
    const tilt = opts.tilt ?? DEFAULT_TILT
    const ct = Math.cos(tilt)
    const st = Math.sin(tilt)
    const rot = opts.rotation
    const l = globeLightInto(LIGHT, opts.lightDir, tilt, opts.axialTilt ?? 0, opts.season)
    const x0 = Math.max(0, Math.floor(cx - R - 1))
    const x1 = Math.min(W - 1, Math.ceil(cx + R + 1))
    const y0 = Math.max(0, Math.floor(cy - R - 1))
    const y1 = Math.min(fb.height - 1, Math.ceil(cy + R + 1))
    const cell = this.cell
    const lit = this.lit
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const k = py * W + px
        const c = cellAt(px, py, cx, cy, R, rot, ct, st, surface.cols, surface.rows)
        cell[k] = c
        if (c >= 0) {
          const u = (px + 0.5 - cx) / R
          const v = -(py + 0.5 - cy) / R
          lit[k] = u * l.x + v * l.y + Math.sqrt(Math.max(0, 1 - u * u - v * v)) * l.z
        }
      }
    }
    const grid: MarkGrid = { stride: W, index: fb.pixels, cell, lit, owner: this.owner, x0, y0, x1, y1, phX: 0, phY: 0, emissive: fb.emissive }
    paintWorld(grid, src.map, { view: src.view, borders: R >= BORDER_R, coast: R >= COAST_R, flash: src.flash, terrain: surface.terrain, owners: src.owners })
    if (src.war !== undefined) {
      paintWarBand(grid, src.map, src.war, src.view, R)
    }
    const cols = surface.cols
    const rows = surface.rows
    const project = (c: number, out: Projected): Projected => {
      const col = c % cols
      const row = (c - col) / cols
      const a = ((col + 0.5) / cols) * TAU - Math.PI - rot
      const lat = Math.PI / 2 - ((row + 0.5) / rows) * Math.PI
      const cl = Math.cos(lat)
      const u = cl * Math.cos(a)
      const qz = cl * Math.sin(a)
      const qy = Math.sin(lat)
      const v = qy * ct + qz * st
      const z = -qy * st + qz * ct
      out.x = cx + u * R - 0.5
      out.y = cy - v * R - 0.5
      out.front = z > FRONT_Z
      out.lit = u * l.x + v * l.y + z * l.z
      return out
    }
    drawWorldMarks(grid, src.map, project, { view: src.view, radius: R })
    if (src.war !== undefined) {
      drawWarMarks(grid, src.war, project, { view: src.view, radius: R, cx, cy, flash: src.flash })
    }
    notePaintCost(WORLD_PAINT_COST.portrait, performance.now() - t0, R)
  }
}

/* The land cell drawGlobe draws at a pixel, -1 off the disc. */
export function cellAt(px: number, py: number, cx: number, cy: number, R: number, rot: number, ct: number, st: number, cols: number, rows: number): number {
  const dx = px + 0.5 - cx
  const dy = py + 0.5 - cy
  const d2 = dx * dx + dy * dy
  if (d2 >= R * R) {
    return -1
  }
  const u = dx / R
  const v = -dy / R
  const z = Math.sqrt(1 - d2 / (R * R))
  const qy = v * ct - z * st
  const qz = v * st + z * ct
  const lat = Math.asin(qy > 1 ? 1 : qy < -1 ? -1 : qy)
  let lon = Math.atan2(qz, u) + rot
  lon -= TAU * Math.floor((lon + Math.PI) / TAU)
  const col = Math.min(cols - 1, Math.floor(((lon + Math.PI) * cols) / TAU))
  const row = Math.min(rows - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) * rows) / Math.PI)))
  return row * cols + col
}
