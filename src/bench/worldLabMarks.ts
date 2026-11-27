import { BLIGHT, ERA, FORM, NONE, PURPOSE } from '../systems/world/config'
import type { BuiltWorld } from '../systems/world/classes'
import { ROUTE, routesOf } from '../systems/world/routes'
import type { WorldState } from '../systems/world/types'
import type { FrameInfo, GlobeView } from './worldLabGlobe'
import { ICONS, type Icon } from './worldLabIcons'
import { DISSOLVE_YEARS, type ViewTown, type WorldView } from './worldLabView'

/* Purpose colours and 3 x 3 glyphs (rows of three bits), the Cities view's icon per purpose. */
export const PURPOSE_STYLE: readonly { name: string; rgb: readonly [number, number, number]; glyph: readonly number[] }[] = [
  { name: 'Capital', rgb: [255, 214, 110], glyph: [0b101, 0b111, 0b111] },
  { name: 'Farming', rgb: [196, 220, 110], glyph: [0b010, 0b111, 0b010] },
  { name: 'Port', rgb: [120, 214, 236], glyph: [0b010, 0b010, 0b111] },
  { name: 'Mining', rgb: [222, 150, 92], glyph: [0b111, 0b010, 0b010] },
  { name: 'Holy', rgb: [208, 160, 255], glyph: [0b010, 0b111, 0b101] },
  { name: 'Fortress', rgb: [214, 120, 120], glyph: [0b101, 0b111, 0b101] },
  { name: 'Industry', rgb: [255, 150, 70], glyph: [0b100, 0b110, 0b111] },
  { name: 'Science', rgb: [170, 210, 255], glyph: [0b111, 0b101, 0b111] },
  { name: 'Spaceport', rgb: [240, 244, 255], glyph: [0b010, 0b010, 0b101] },
]

const CROWN = [0b10101, 0b11111, 0b11111]
const ROAD: readonly [number, number, number] = [176, 150, 112]
const LANE: readonly [number, number, number] = [110, 180, 220]
const RUIN_RGB: readonly [number, number, number] = [150, 140, 128]
const EMBER: readonly [number, number, number] = [255, 120, 50]
const NIGHT_LIGHT: readonly [number, number, number] = [255, 196, 96]
const LIT_LATE: readonly [number, number, number] = [235, 240, 255]
const OUTLINE: readonly [number, number, number] = [10, 12, 20]

function line(g: GlobeView, x0: number, y0: number, x1: number, y1: number, rgb: readonly number[], a: number, dotted: boolean): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let k = 0; k <= n; k++) {
    if (dotted && k % 2 === 1) {
      continue
    }
    g.blend(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, rgb, a)
  }
}

/* The model's own routes (routes.ts, the graph the plague walks): roads and sea lanes; a route between two sick towns is drawn in the plague's colour. */
export function drawRoutes(g: GlobeView, world: BuiltWorld, s: WorldState, v: WorldView): void {
  if (s.era < ERA.villages) {
    return
  }
  const land = world.land
  const routes = routesOf(s, land, s.era)
  for (const r of land.habList) {
    const a = g.project(world, land.site[r])
    if (!a.front) {
      continue
    }
    for (let e = routes.start[r]; e < routes.start[r + 1]; e++) {
      const t = routes.to[e]
      if (t < r) {
        continue
      }
      const b = g.project(world, land.site[t])
      if (!b.front) {
        continue
      }
      const sick = v.plague[r] >= 1 && v.plague[t] > 0
      const lane = routes.kind[e] === ROUTE.lane
      const rgb = sick ? ICONS.plague.rgb : lane ? LANE : ROAD
      line(g, a.x, a.y, b.x, b.y, rgb, sick ? 0.9 : lane ? 0.45 : s.era >= ERA.industrial ? 0.75 : 0.5, lane)
    }
  }
}

function stamp(g: GlobeView, x: number, y: number, rows: readonly number[], width: number, rgb: readonly number[], a: number): void {
  for (let j = 0; j < rows.length; j++) {
    for (let i = 0; i < width; i++) {
      if ((rows[j] >> (width - 1 - i)) & 1) {
        g.blend(x + i, y + j, rgb, a)
      }
    }
  }
}

/* A pictogram with a dark halo, centred on (x, y). */
export function stampIcon(g: GlobeView, icon: Icon, x: number, y: number, a: number): void {
  const halo = icon.rows.map((row, j) => row | (row << 1) | (row >> 1) | (icon.rows[j - 1] ?? 0) | (icon.rows[j + 1] ?? 0))
  stamp(g, x - 4, y - 3, halo.map((row) => row << 1), 9, OUTLINE, 0.7 * a)
  stamp(g, x - 3, y - 3, icon.rows, 7, icon.rgb, a)
}

function sizeClass(size: number): number {
  return size >= 40 ? 3 : size >= 4 ? 2 : size >= 0.3 ? 1 : 0
}

/* Towns by size and purpose, capitals crowned; ruins as dim crosses, a fresh one smouldering; on the night side the towns glow. Only the flicker moves between ticks. */
export function drawCities(g: GlobeView, world: BuiltWorld, v: WorldView, info: FrameInfo): void {
  const late = v.era >= ERA.space
  for (const town of v.towns) {
    const p = g.project(world, world.land.site[town.region])
    if (!p.front) {
      continue
    }
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    if (town.ruin) {
      if (info.view !== 'natural') {
        const age = v.year - town.diedAt
        const hot = !v.past && age >= 0 && age < DISSOLVE_YEARS / 3 ? 1 - age / (DISSOLVE_YEARS / 3) : 0
        const ember = 0.6 + 0.4 * Math.sin(info.time * 7 + town.id)
        stamp(g, x - 1, y - 1, [0b101, 0b010, 0b101], 3, hot > 0 ? EMBER : RUIN_RGB, hot > 0 ? 0.5 + 0.5 * hot * ember : info.view === 'cities' ? 0.9 : 0.5)
      }
      continue
    }
    const night = g.litAt(x, y) <= 0
    const flicker = 0.75 + 0.25 * Math.sin(info.time * 3 + town.id * 1.7)
    const k = sizeClass(town.size)
    if (info.view === 'natural') {
      if (night && k > 0) {
        const glow = late ? LIT_LATE : NIGHT_LIGHT
        const shell = world.kind.under ? 0.3 : 1
        g.blend(x, y, glow, 0.9 * flicker * shell)
        if (k >= 2) {
          g.blend(x + 1, y, glow, 0.6 * flicker * shell)
          g.blend(x, y + 1, glow, 0.6 * flicker * shell)
        }
        if (k >= 3) {
          g.blend(x - 1, y, glow, 0.5 * flicker * shell)
          g.blend(x, y - 1, glow, 0.5 * flicker * shell)
        }
      }
      continue
    }
    const style = PURPOSE_STYLE[town.purpose] ?? PURPOSE_STYLE[PURPOSE.farming]
    const hover = info.hoverCountry >= 0 && town.country !== info.hoverCountry
    const alpha = hover ? 0.35 : 1
    if (info.view === 'cities') {
      const rgb = night ? (late ? LIT_LATE : NIGHT_LIGHT) : style.rgb
      if (k >= 2) {
        stamp(g, x - 2, y - 2, [0b11111, 0b11111, 0b11111, 0b11111, 0b11111], 5, OUTLINE, 0.55 * alpha)
        stamp(g, x - 1, y - 1, style.glyph, 3, rgb, alpha * (night ? flicker : 1))
        if (k >= 3) {
          stamp(g, x - 2, y - 2, [0b10001, 0, 0, 0, 0b10001], 5, rgb, 0.7 * alpha)
        }
      } else {
        g.blend(x, y, rgb, (k === 0 ? 0.55 : 0.9) * alpha * (night ? flicker : 1))
      }
    } else {
      const roof: readonly number[] = night ? NIGHT_LIGHT : [244, 240, 228]
      g.blend(x, y, roof, (k === 0 ? 0.5 : 0.95) * alpha * (night ? flicker : 1))
      if (k >= 2) {
        g.blend(x + 1, y, roof, 0.8 * alpha)
        g.blend(x, y + 1, roof, 0.8 * alpha)
      }
    }
    if (town.capital && info.view === 'countries') {
      stamp(g, x - 3, y - 6, [0b1111111, ...CROWN.map((r) => (r << 1) | 0b1000001), 0b1111111], 7, OUTLINE, 0.7 * alpha)
      stamp(g, x - 2, y - 5, CROWN, 5, PURPOSE_STYLE[PURPOSE.capital].rgb, alpha)
    }
  }
}

function biggestTown(v: WorldView, keep: (t: ViewTown) => boolean): ViewTown | undefined {
  let best: ViewTown | undefined
  for (const t of v.towns) {
    if (keep(t) && (best === undefined || t.size > best.size)) {
      best = t
    }
  }
  return best
}

/* Which events are on the globe now, by pictogram key, with the region each one is pinned to (-1 for none). Read by the globe and the legend alike. */
export function eventsOf(v: WorldView, s: WorldState | null): Map<string, number> {
  const on = new Map<string, number>()
  const front = v.front.findIndex((f, r) => f === 1 && v.owner[r] !== NONE)
  if (front >= 0) {
    on.set('war', front)
  }
  const blight = (kind: number): number | undefined => (v.past ? undefined : s?.blights.find((b) => b.kind === kind)?.origin)
  const sick = biggestTown(v, (t) => !t.ruin && v.plague[t.region] >= 1)
  if (sick !== undefined || blight(BLIGHT.plague) !== undefined) {
    on.set('plague', blight(BLIGHT.plague) ?? sick?.region ?? -1)
  }
  const hungry = v.famine.findIndex((f) => f >= 1)
  if (hungry >= 0) {
    on.set('famine', blight(BLIGHT.famine) ?? hungry)
  }
  const joined = biggestTown(v, (t) => !t.ruin && v.joined[t.region] > 0.2)
  if (joined !== undefined) {
    on.set('union', joined.region)
  }
  const fresh = biggestTown(v, (t) => !t.ruin && t.capital && v.rising[t.region] > 0.2 && t.country !== NONE && v.countries[t.country]?.form === FORM.plain)
  if (fresh !== undefined) {
    on.set(v.countries[fresh.country].parent >= 0 ? 'breakup' : 'rise', fresh.region)
  }
  if (v.oldFade > 0) {
    on.set('fall', biggestTown(v, (t) => t.ruin && t.diedAt >= v.year - DISSOLVE_YEARS)?.region ?? -1)
  }
  if (v.towns.some((t) => t.ruin)) {
    on.set('ruin', -1)
  }
  return on
}

/* The pictograms pinned where each event is happening, pulsing gently so the eye finds them. */
export function drawEvents(g: GlobeView, world: BuiltWorld, v: WorldView, s: WorldState | null, info: FrameInfo): void {
  const pulse = 0.75 + 0.25 * Math.sin(info.time * 4)
  for (const [key, region] of eventsOf(v, s)) {
    if (region < 0 || key === 'ruin') {
      continue
    }
    const p = g.project(world, world.land.site[region])
    if (p.front) {
      stampIcon(g, ICONS[key as keyof typeof ICONS], Math.round(p.x) + 4, Math.round(p.y) - 6, pulse)
    }
  }
}
