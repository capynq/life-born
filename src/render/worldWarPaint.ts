import { BAYER4 } from './dither'
import { PALETTE_RGB } from './palette'
import { COUNTRY_STEP, countryInk, WORLD_MARK } from './worldInk'
import type { WorldMap } from './worldMap'
import type { MarkGrid, Project, Projected } from './worldMarks'
import type { WorldView } from './worldPaint'
import type { WarLook } from './worldWar'
import { CROSS_BELOW, CROSS_R, HATCH_R, QUIET_R } from './worldWar.constants'

/* A war on the watched home world drawn over its view (LB-133). Countries and Cities: the region a war took is hatched in broad diagonal stripes of the side holding it and the side it was taken from (the front's own hatch is a thin red one), and a crossed mark stands just below the site where the war is fought (its taken region, else the middle of its front; below, so a town's crown above the site does not hide it), bright for the newest two, grey for older ones, thinning out as a war that has ended fades; a town just taken blinks white, one sacked blinks red. Natural: only a small quiet cross. Nothing is drawn with no war. */
const X5 = [0b10001, 0b01010, 0b00100, 0b01010, 0b10001] as const
const X7 = [0b1100011, 0b1110111, 0b0111110, 0b0011100, 0b0111110, 0b1110111, 0b1100011] as const
const X3 = [0b101, 0b010, 0b101] as const
const RING = [0b11111, 0b10001, 0b10001, 0b10001, 0b11111] as const
const at: Projected = { x: 0, y: 0, front: false, lit: 0 }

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

function stamp(g: MarkGrid, x: number, y: number, rows: readonly number[], width: number, ink: number, glow: number, alpha: number): void {
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < width; i++) {
      if ((rows[j] >> (width - 1 - i)) & 1) {
        put(g, x + i, y + j, ink, glow, alpha)
      }
    }
  }
}

/* The taken regions' hatch, over the paint and under the marks. */
export function paintWarRegions(g: MarkGrid, map: WorldMap, look: WarLook, view: WorldView, radius: number): void {
  if (view === 'natural' || radius < HATCH_R) {
    return
  }
  const byRegion = new Map<number, number>()
  look.marks.forEach((m, i) => {
    if (m.took && m.region >= 0 && !byRegion.has(m.region)) {
      byRegion.set(m.region, i)
    }
  })
  if (byRegion.size === 0) {
    return
  }
  const cellRegion = map.land.cellRegion
  const { stride, cell, lit, index, phX, phY } = g
  for (let y = g.y0; y <= g.y1; y++) {
    const by = ((y + phY) & 3) << 2
    for (let x = g.x0; x <= g.x1; x++) {
      const k = y * stride + x
      const c = cell[k]
      if (c < 0) {
        continue
      }
      const i = byRegion.get(cellRegion[c])
      if (i === undefined) {
        continue
      }
      const m = look.marks[i]
      const band = ((x + phX + y + phY) >> 1) & 3
      if ((m.rank > 0 && band !== 0) || BAYER4[by | ((x + phX) & 3)] >= m.alpha) {
        continue
      }
      const side = (band & 1) === 0 ? m.holder : m.loser
      const step = lit[k] > 0 ? (view === 'cities' ? COUNTRY_STEP.day : COUNTRY_STEP.light) : COUNTRY_STEP.dusk
      index[k] = countryInk(map.colour[side & 255], step)
    }
  }
}

/* The crossed marks and the blinking towns, after the view's own marks. */
export function drawWarMarks(g: MarkGrid, look: WarLook, project: Project, view: WorldView, radius: number): void {
  const quiet = view === 'natural'
  if (radius < (quiet ? QUIET_R : CROSS_R)) {
    return
  }
  for (let i = look.marks.length - 1; i >= 0; i--) {
    const m = look.marks[i]
    if (m.cell < 0 || !project(m.cell, at).front) {
      continue
    }
    const x = Math.round(at.x)
    const y = Math.round(at.y) + CROSS_BELOW
    if (quiet) {
      stamp(g, x - 1, y - 1, X3, 3, m.rank > 0 ? WORLD_MARK.ruin : WORLD_MARK.front, 0, m.alpha)
      continue
    }
    const bright = m.rank === 0
    stamp(g, x - 3, y - 3, X7, 7, WORLD_MARK.outline, 0, m.alpha)
    stamp(g, x - 2, y - 2, X5, 5, bright ? WORLD_MARK.frontHot : m.rank === 1 ? WORLD_MARK.front : WORLD_MARK.ruin, bright ? 0.5 : 0, m.alpha)
  }
  if (quiet) {
    return
  }
  for (const f of look.flashes) {
    if (!f.on || !project(f.cell, at).front) {
      continue
    }
    stamp(g, Math.round(at.x) - 2, Math.round(at.y) - 2, RING, 5, f.razed ? WORLD_MARK.front : WORLD_MARK.town, 0.8, 1)
  }
}
