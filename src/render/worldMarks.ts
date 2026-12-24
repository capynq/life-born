import { ERA } from '../systems/world/config'
import { PALETTE_RGB } from './palette'
import type { PaintGrid, WorldView } from './worldPaint'
import type { WorldMap, WorldRoute, WorldTown } from './worldMap'
import { ERA_INK, WORLD_MARK } from './worldInk'
import { mainRoads, sizeClass } from './worldRoads'
import { WHOLE_LINE, type ShownLine } from './way/lineWay'
import type { WorldLook } from './way/worldWay'

/* The marks a home world's views stamp over their paint (LB-124 W4), projected from each town's site cell so they turn with the globe: Countries puts a crown on every capital and a dot on each town; Cities draws the main roads and sea lanes (worldRoads), then every town by size in its era's colour (lit up on the night side), its ruins (and those an earlier record left) as small crosses and its capital crowned. Each mark shows from the globe size where it can be read. */
export interface Projected {
  x: number
  y: number
  front: boolean
  lit: number
}

export type Project = (cell: number, out: Projected) => Projected

export interface MarkGrid extends PaintGrid {
  emissive: Float32Array | null
}

export interface MarkOptions {
  view: WorldView
  /* The globe's radius in pixels: a mark shows only where it can be read. */
  radius: number
  /* Part way between two states: the towns and roads as they are just then. */
  look?: WorldLook | null
}

const TOWN_DOTS_R = 16
const CROWN_R = 22
const ROUTES_R = 24
const GLYPH_R = 34
const RUINS_R = 30
const NIGHT_GLOW = 0.9
const FIRE_GLOW = 0.4
const CROWN = [0b10101, 0b11111, 0b11111] as const
const scratch: Projected = { x: 0, y: 0, front: false, lit: 0 }
const other: Projected = { x: 0, y: 0, front: false, lit: 0 }

function put(g: MarkGrid, x: number, y: number, ink: number, glow = 0): void {
  if (x < g.x0 || y < g.y0 || x > g.x1 || y > g.y1) {
    return
  }
  const k = y * g.stride + x
  if (g.cell[k] < 0) {
    return
  }
  g.index[k] = ink
  if (glow > 0 && g.emissive !== null) {
    const p = ink * 3
    g.emissive[k * 3] += (PALETTE_RGB[p] / 255) * glow
    g.emissive[k * 3 + 1] += (PALETTE_RGB[p + 1] / 255) * glow
    g.emissive[k * 3 + 2] += (PALETTE_RGB[p + 2] / 255) * glow
  }
}

function stamp(g: MarkGrid, x: number, y: number, rows: readonly number[], width: number, ink: number): void {
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < width; i++) {
      if ((rows[j] >> (width - 1 - i)) & 1) {
        put(g, x + i, y + j, ink)
      }
    }
  }
}

function crown(g: MarkGrid, x: number, y: number): void {
  stamp(g, x - 3, y - 6, [0b1111111, ...CROWN.map((r) => (r << 1) | 0b1000001), 0b1111111], 7, WORLD_MARK.outline)
  stamp(g, x - 2, y - 5, CROWN, 5, WORLD_MARK.crown)
  put(g, x - 2, y - 3, WORLD_MARK.crownDark)
  put(g, x + 2, y - 3, WORLD_MARK.crownDark)
}

function ruinCross(g: MarkGrid, x: number, y: number): void {
  stamp(g, x - 1, y - 1, [0b101, 0b010, 0b101], 3, WORLD_MARK.ruin)
}

/* A road (a line) or a sea lane (dots) between two towns, in its quiet day ink or its night one by the light on each pixel, as far as it has come. */
function roadLine(g: MarkGrid, x0: number, y0: number, x1: number, y1: number, { item: { lane }, share, ahead }: ShownLine<WorldRoute>): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  const day = lane ? WORLD_MARK.lane : WORLD_MARK.road
  const night = lane ? WORLD_MARK.laneNight : WORLD_MARK.roadNight
  for (let k = 1; k < n; k++) {
    if ((!lane || k % 2 === 0) && (ahead ? k : n - k) <= share * n) {
      const x = Math.round(x0 + ((x1 - x0) * k) / n)
      const y = Math.round(y0 + ((y1 - y0) * k) / n)
      put(g, x, y, g.lit[y * g.stride + x] > 0 ? day : night)
    }
  }
}

function nightInk(era: number): number {
  return era >= ERA.space ? WORLD_MARK.nightLate : WORLD_MARK.night
}

function townGlyph(g: MarkGrid, town: WorldTown, x: number, y: number, night: boolean, big: boolean): void {
  const k = sizeClass(town.size)
  const ink = night ? nightInk(town.era) : ERA_INK[Math.min(ERA_INK.length - 1, Math.max(0, town.era))]
  const glow = night ? NIGHT_GLOW * (0.4 + 0.2 * k) : 0
  if (!big || k < 2) {
    put(g, x, y, ink, glow)
    if (k >= 2) {
      put(g, x + 1, y, ink, glow * 0.6)
    }
    return
  }
  stamp(g, x - 2, y - 2, k >= 3 ? [0b11111, 0b11111, 0b11111, 0b11111, 0b11111] : [0b01110, 0b11111, 0b11111, 0b11111, 0b01110], 5, WORLD_MARK.outline)
  stamp(g, x - 1, y - 1, k >= 3 ? [0b111, 0b111, 0b111] : [0b010, 0b111, 0b010], 3, ink)
  if (glow > 0) {
    put(g, x, y, ink, glow)
  }
}

/* A town that falls: flames over it, still ones. */
function flames(g: MarkGrid, x: number, y: number): void {
  put(g, x - 1, y - 1, WORLD_MARK.battleHot, FIRE_GLOW)
  put(g, x + 1, y - 1, WORLD_MARK.battleHot, FIRE_GLOW)
  put(g, x, y - 1, WORLD_MARK.frontHot, FIRE_GLOW)
  put(g, x, y - 2, WORLD_MARK.battleHot, FIRE_GLOW)
  put(g, x, y, WORLD_MARK.frontHot, FIRE_GLOW)
}

export function drawWorldMarks(g: MarkGrid, map: WorldMap, project: Project, o: MarkOptions): void {
  const R = o.radius
  if (o.view === 'natural' || R < TOWN_DOTS_R) {
    return
  }
  if (o.view === 'cities' && R >= ROUTES_R) {
    for (const line of o.look?.roads ?? mainRoads(map).map(WHOLE_LINE)) {
      const a = project(line.item.a, scratch)
      const b = project(line.item.b, other)
      if (a.front && b.front) {
        roadLine(g, Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y), line)
      }
    }
  }
  if (o.view === 'cities' && R >= RUINS_R) {
    for (const ruin of map.earlier ?? []) {
      const p = project(ruin.cell, scratch)
      if (p.front) {
        ruinCross(g, Math.round(p.x), Math.round(p.y))
      }
    }
  }
  const towns = o.look?.towns ?? map.towns
  for (const town of towns) {
    const p = project(town.cell, scratch)
    if (!p.front) {
      continue
    }
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    const night = p.lit <= 0
    if (town.ruin) {
      if (o.view === 'cities' && R >= RUINS_R) {
        ruinCross(g, x, y)
      }
      continue
    }
    if (o.view === 'cities') {
      townGlyph(g, town, x, y, night, R >= GLYPH_R)
    } else if (sizeClass(town.size) >= 1) {
      put(g, x, y, night ? nightInk(town.era) : WORLD_MARK.town, night ? NIGHT_GLOW * 0.5 : 0)
    }
    if (o.look?.burning.has(town.id)) {
      flames(g, x, y)
    }
  }
  if (R < CROWN_R) {
    return
  }
  for (const town of towns) {
    if (!town.capital) {
      continue
    }
    const p = project(town.cell, scratch)
    if (p.front) {
      crown(g, Math.round(p.x), Math.round(p.y))
    }
  }
}
