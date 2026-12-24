import { BAYER4 } from './dither'
import { PALETTE_RGB } from './palette'
import { WORLD_MARK } from './worldInk'
import type { WorldMap } from './worldMap'
import type { MarkGrid, Project, Projected } from './worldMarks'
import type { WorldView } from './worldPaint'
import type { WarLook } from './worldWar'
import { pairOf } from './way/battleWay'
import type { TownRing, WorldLook } from './way/worldWay'
import { warBand } from './worldWarBand'
import { BATTLE_GLOW, BATTLE_INSET, BATTLE_R, BIG_BATTLE_R, RING_GLOW, MID_BATTLE_R, QUIET_R, SMALL_BATTLE_R, STRIPES_R } from './worldWar.constants'
import { BATTLE_BIG, BATTLE_MID, BATTLE_QUIET, BATTLE_SMALL, BATTLE_TINY, TOWN_RING } from './worldWarSprites.constants'

/* A war on the watched home world drawn over its view (LB-133). The Countries view paints the red front line and the stripes beside the fighting itself (worldPaint); the Cities view, which has no country colours, gets the stripes here. In both, crossed swords on a red disc stand on the edge the war is fought on (battleCell), larger on a larger globe, the newest war's a size up, glowing, older ones smaller, grey from the third; a mark thins out as a war that has ended fades. A town just taken wears a white ring that thins out, one sacked a red one (drawTownRings). Natural: only a small quiet cross. Nothing is drawn with no war. */
const at: Projected = { x: 0, y: 0, front: false, lit: 0 }

export interface MarkPlace {
  view: WorldView
  /* The globe's radius and its centre on the grid, in pixels. */
  radius: number
  cx: number
  cy: number
}

type Inks = Readonly<Record<string, number>>

function put(g: MarkGrid, x: number, y: number, ink: number, glow: number, alpha: number): void {
  if (x < g.x0 || y < g.y0 || x > g.x1 || y > g.y1) {
    return
  }
  const k = y * g.stride + x
  if (g.cell[k] < 0 || (alpha < 1 && BAYER4[(((y + g.phY) & 3) << 2) | ((x + g.phX) & 3)] >= alpha)) {
    return
  }
  g.index[k] = ink
  if (glow > 0 && g.emissive !== null) {
    g.emissive[k * 3] += (PALETTE_RGB[ink * 3] / 255) * glow
    g.emissive[k * 3 + 1] += (PALETTE_RGB[ink * 3 + 1] / 255) * glow
    g.emissive[k * 3 + 2] += (PALETTE_RGB[ink * 3 + 2] / 255) * glow
  }
}

/* A sprite centred on (x, y). */
function stamp(g: MarkGrid, x: number, y: number, rows: readonly string[], inks: Inks, glow: number, alpha: number): void {
  const half = rows.length >> 1
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ink = inks[row[i]]
      if (ink !== undefined) {
        put(g, x + i - half, y + j - half, ink, row[i] === 'o' ? 0 : glow, alpha)
      }
    }
  })
}

/* The Cities view's stripes beside the fighting, over the paint and under the marks. */
export function paintWarBand(g: MarkGrid, map: WorldMap, look: WarLook, view: WorldView, radius: number, way: WorldLook | null = null): void {
  if (view !== 'cities' || radius < STRIPES_R || (way === null && look.marks.length === 0)) {
    return
  }
  const cells = way?.band ?? warBand(map).cells
  if (!cells.includes(1)) {
    return
  }
  for (let y = g.y0; y <= g.y1; y++) {
    for (let x = g.x0; x <= g.x1; x++) {
      const k = y * g.stride + x
      if (((x + g.phX + y + g.phY) & 3) === 0 && g.cell[k] >= 0 && cells[g.cell[k]] === 1) {
        g.index[k] = WORLD_MARK.front
      }
    }
  }
}

const SIZES = [BATTLE_TINY, BATTLE_SMALL, BATTLE_MID, BATTLE_BIG] as const

/* The battle mark's sprite for a globe's radius and a war's rank (0 the newest). */
export function battleSprite(radius: number, rank: number): readonly string[] {
  const size = radius >= BIG_BATTLE_R ? 3 : radius >= MID_BATTLE_R ? 2 : radius >= SMALL_BATTLE_R ? 1 : 0
  return SIZES[Math.max(0, size - (rank > 0 ? 1 : 0))]
}

function battleInks(rank: number): Inks {
  const disc = rank > 1 ? WORLD_MARK.ruin : WORLD_MARK.battle
  return { o: WORLD_MARK.outline, r: disc, w: WORLD_MARK.town, h: WORLD_MARK.crown }
}

/* The battle marks, after the view's own marks: part way between two states, where each has come to. */
export function drawWarMarks(g: MarkGrid, look: WarLook, project: Project, o: MarkPlace, way: WorldLook | null = null): void {
  const quiet = o.view === 'natural'
  if (o.radius < (quiet ? QUIET_R : BATTLE_R)) {
    return
  }
  for (let i = look.marks.length - 1; i >= 0; i--) {
    const m = look.marks[i]
    const cell = way?.battles.get(pairOf(m.a, m.b)) ?? m.cell
    if (cell < 0 || !project(cell, at).front) {
      continue
    }
    if (quiet) {
      stamp(g, Math.round(at.x), Math.round(at.y), BATTLE_QUIET, { w: m.rank > 0 ? WORLD_MARK.ruin : WORLD_MARK.front }, 0, m.alpha)
      continue
    }
    const rows = battleSprite(o.radius, m.rank)
    const far = Math.hypot(at.x - o.cx, at.y - o.cy)
    const most = Math.max(0, o.radius - rows.length / 2 - BATTLE_INSET)
    const pull = far > most ? most / far : 1
    stamp(g, Math.round(o.cx + (at.x - o.cx) * pull), Math.round(o.cy + (at.y - o.cy) * pull), rows, battleInks(m.rank), m.rank === 0 ? BATTLE_GLOW : 0, m.alpha)
  }
}

export function drawTownRings(g: MarkGrid, rings: readonly TownRing[], project: Project): void {
  for (const ring of rings) {
    if (project(ring.cell, at).front) {
      stamp(g, Math.round(at.x), Math.round(at.y), TOWN_RING, { x: ring.razed ? WORLD_MARK.front : WORLD_MARK.town }, RING_GLOW * ring.alpha, ring.alpha)
    }
  }
}
