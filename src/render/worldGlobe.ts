import type { Surface } from '../surface/types'
import type { Framebuffer } from './framebuffer'
import type { SpriteBuffers } from './closeGlobeSprite'
import type { Shading, WorldTexels } from './closeGlobeShade'
import { DEFAULT_TILT, TAU } from './globe'
import type { DetailMap, GlobeDetail } from './globeDetail'
import type { WorldMap } from './worldMap'
import { drawWorldMarks, type MarkGrid, type Projected } from './worldMarks'
import { COAST_R, paintWorld, shownOwners, type WorldView } from './worldPaint'
import { NONE } from '../systems/world/config'
import { notePaintCost, WORLD_PAINT_COST } from './worldInk'
import { hasWarMarks, type WarLook } from './worldWar'
import { drawWarMarks, paintWarBand } from './worldWarPaint'

/* A home world's view on the close-up globe (LB-124 W4): what the globe is handed, and the layer that paints it into the globe's sprite right after the shading, so it turns, lights and caches with the globe and anything drawn later (a moon in front, the rings) stays on top. The sprite is redrawn only when its key moves; `key` folds the map's version, the view and the war flash into it. Below BORDER_R the countries are fills only. */
export interface WorldPaintSource {
  map: WorldMap
  view: WorldView
  flash: boolean
  key: number
  /* A war's marks (LB-133), and the owners per cell while a taken region sweeps in; absent, none. */
  war?: WarLook
  owners?: Uint8Array
  /* The moving traffic (LB-133): drawn over the globe after its sprite, so it is never part of the sprite or its key. */
  traffic?: GlobeOverlay
}

/* Something drawn on the framebuffer over the blitted globe each frame: `s` is the shading the sprite was made with, (ox, oy) the pixel its centre sits on. */
export interface GlobeOverlay {
  draw(fb: Framebuffer, s: Pick<Shading, 'R' | 'rotTurns' | 'lx' | 'ly' | 'lz' | 'cols' | 'rows'>, ox: number, oy: number, view: WorldView): void
}

export interface Dir3 {
  x: number
  y: number
  z: number
}

/* Whether a view paints or marks the globe itself, so nothing may drift over it: any but a Natural one in peace. */
export function marksGlobe(src: WorldPaintSource): boolean {
  return src.view !== 'natural' || hasWarMarks(src.war)
}

const BORDER_R = 12
const FRONT_Z = 0.08
const VIEW_CT = Math.cos(DEFAULT_TILT)
const VIEW_ST = Math.sin(DEFAULT_TILT)

export function worldPaintKey(map: WorldMap, view: WorldView, flash: boolean): number {
  return map.version * 8 + (view === 'countries' ? 1 : view === 'cities' ? 2 : 3) * 2 + (flash ? 1 : 0)
}

/* Where a land cell sits on the globe as shaded: about the point `half` of the sprite (its centre), with whether it faces the viewer and how much the star lights it. The marks and the city view (LB-133 step 5) read the same projection. */
export function projectGlobeCell(s: Pick<Shading, 'R' | 'rotTurns' | 'lx' | 'ly' | 'lz'>, cols: number, rows: number, half: number, c: number, out: Projected): Projected {
  const col = c % cols
  const row = (c - col) / cols
  const a = ((col + 0.5) / cols - s.rotTurns) * TAU - Math.PI
  const lat = Math.PI / 2 - ((row + 0.5) / rows) * Math.PI
  const cl = Math.cos(lat)
  const u = cl * Math.cos(a)
  const qz = cl * Math.sin(a)
  const qy = Math.sin(lat)
  const v = qy * VIEW_CT + qz * VIEW_ST
  const z = -qy * VIEW_ST + qz * VIEW_CT
  out.x = half + u * s.R - 0.5
  out.y = half - v * s.R - 0.5
  out.front = z > FRONT_Z
  out.lit = u * s.lx + v * s.ly + z * s.lz
  return out
}

/* A land cell's centre as a unit vector in the globe's own frame (before its turn and tilt). */
export function cellDirInto(cols: number, rows: number, c: number, out: Dir3): Dir3 {
  const col = c % cols
  const row = (c - col) / cols
  const lon = ((col + 0.5) / cols) * TAU
  const lat = Math.PI / 2 - ((row + 0.5) / rows) * Math.PI
  const cl = Math.cos(lat)
  out.x = cl * Math.cos(lon)
  out.y = Math.sin(lat)
  out.z = cl * Math.sin(lon)
  return out
}

/* A unit vector of the globe's own frame `alt` radii above the ground, projected as projectGlobeCell projects a cell (the same turn and tilt). A point on the ground is shown where it faces the viewer; one above it also where it stands clear of the disc. */
export function projectGlobeDir(s: Pick<Shading, 'R' | 'rotTurns' | 'lx' | 'ly' | 'lz'>, d: Dir3, alt: number, half: number, out: Projected): Projected {
  const phi = -s.rotTurns * TAU - Math.PI
  const cp = Math.cos(phi)
  const sp = Math.sin(phi)
  const u = d.x * cp - d.z * sp
  const qz = d.x * sp + d.z * cp
  const qy = d.y
  const v = qy * VIEW_CT + qz * VIEW_ST
  const z = -qy * VIEW_ST + qz * VIEW_CT
  const k = 1 + alt
  out.x = half + u * k * s.R - 0.5
  out.y = half - v * k * s.R - 0.5
  out.front = alt <= 0 ? z > FRONT_Z : z > 0 || (u * u + v * v) * k * k > 1
  out.lit = u * s.lx + v * s.ly + z * s.lz
  return out
}

export class WorldGlobeLayer {
  private readonly texels: WorldTexels = { cell: new Int32Array(0), owner: new Uint8Array(0), lit: new Float32Array(0), cells: null, owners: new Uint8Array(0) }
  private prepMs = 0
  /* Painted on the plain cell grid while the warped texel map is still being built: the sprite asks again next frame. */
  rough = false

  /* Whether this surface can carry the world's map: the land grid must be the picture's own. */
  static fits(surface: Surface, map: WorldMap): boolean {
    return surface.cols === map.land.cols && surface.rows === map.land.rows
  }

  /* Before the shading: the buffers it fills per pixel, cleared, and the maps it reads. */
  prepare(buf: SpriteBuffers, detailMap: DetailMap, detail: GlobeDetail | null, surface: Surface, src: WorldPaintSource): WorldTexels {
    const t0 = performance.now()
    const t = this.texels
    const n = buf.stride * buf.stride
    if (t.cell.length < n) {
      t.cell = new Int32Array(n)
      t.owner = new Uint8Array(n)
      t.lit = new Float32Array(n)
    }
    for (let y = 0; y < buf.size; y++) {
      t.cell.fill(-1, y * buf.stride, y * buf.stride + buf.size)
      t.owner.fill(NONE, y * buf.stride, y * buf.stride + buf.size)
    }
    const W = detailMap.width
    t.cells = W > surface.cols && detail !== null ? detail.cellsAt(W) : null
    this.rough = W > surface.cols && t.cells === null
    t.owners = src.owners ?? shownOwners(src.map)
    this.prepMs = performance.now() - t0
    return t
  }

  /* After the shading: the paint and the marks. */
  apply(s: Shading, buf: SpriteBuffers, surface: Surface, src: WorldPaintSource): void {
    const stride = buf.stride
    const size = buf.size
    const t0 = performance.now()
    const { cell, lit, owner } = this.texels
    const cols = surface.cols
    const rows = surface.rows
    const grid: MarkGrid = { stride, index: buf.index, cell, lit, owner, x0: 0, y0: 0, x1: size - 1, y1: size - 1, phX: s.phX, phY: s.phY, emissive: buf.emissive }
    if (src.view !== 'natural') {
      paintWorld(grid, src.map, { view: src.view, borders: s.R >= BORDER_R, coast: s.R >= COAST_R, flash: src.flash, terrain: surface.terrain }, true)
    }
    const half = size / 2
    const project = (c: number, out: Projected): Projected => projectGlobeCell(s, cols, rows, half, c, out)
    if (src.war !== undefined) {
      paintWarBand(grid, src.map, src.war, src.view, s.R)
    }
    drawWorldMarks(grid, src.map, project, { view: src.view, radius: s.R })
    if (src.war !== undefined) {
      drawWarMarks(grid, src.war, project, { view: src.view, radius: s.R, cx: half, cy: half, flash: src.flash })
    }
    buf.live = true
    notePaintCost(WORLD_PAINT_COST.close, this.prepMs + performance.now() - t0, s.R)
  }
}
