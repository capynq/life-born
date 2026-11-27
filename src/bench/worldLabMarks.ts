import { ERA, NO_CITY, PURPOSE, WORLD } from '../systems/world/config'
import type { BuiltWorld } from '../systems/world/classes'
import type { City, WorldState } from '../systems/world/types'
import type { FrameInfo, GlobeView } from './worldLabGlobe'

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
const RUIN: readonly [number, number, number] = [150, 140, 128]
const NIGHT_LIGHT: readonly [number, number, number] = [255, 196, 96]
const LIT_LATE: readonly [number, number, number] = [235, 240, 255]
const LANES_PER_PORT = 2
const OUTLINE: readonly [number, number, number] = [10, 12, 20]

function siteOf(world: BuiltWorld, region: number): number {
  return world.land.site[region]
}

function line(g: GlobeView, x0: number, y0: number, x1: number, y1: number, rgb: readonly number[], a: number, dotted: boolean): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let k = 0; k <= n; k++) {
    if (dotted && k % 2 === 1) {
      continue
    }
    g.blend(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, rgb, a)
  }
}

/* Roads between cities of neighbouring regions, and from each port two sea lanes to the nearest towns over the era's sea links; derived from the city list each frame, nothing stored. */
export function drawRoutes(g: GlobeView, world: BuiltWorld, s: WorldState): void {
  const land = world.land
  if (s.era < ERA.villages) {
    return
  }
  const sea = WORLD.seaReach[s.era]
  for (const r of land.habList) {
    if (s.city[r] === NO_CITY) {
      continue
    }
    const a = g.project(world, siteOf(world, r))
    if (!a.front) {
      continue
    }
    for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
      const t = land.eTo[e]
      if (t > r && s.city[t] !== NO_CITY) {
        const b = g.project(world, siteOf(world, t))
        if (b.front) {
          line(g, a.x, a.y, b.x, b.y, ROAD, s.era >= ERA.industrial ? 0.75 : 0.5, false)
        }
      }
    }
    const city = cityAt(s, r)
    if (s.era < ERA.kingdoms || city === undefined || city.purpose !== PURPOSE.port) {
      continue
    }
    const near: number[] = []
    for (let e = land.sStart[r]; e < land.sStart[r + 1]; e++) {
      const t = land.sTo[e]
      if (land.sDist[e] <= sea && s.city[t] !== NO_CITY && land.coast[t] > 0) {
        near.push(e)
      }
    }
    near.sort((x, y) => land.sDist[x] - land.sDist[y] || land.sTo[x] - land.sTo[y])
    for (const e of near.slice(0, LANES_PER_PORT)) {
      const b = g.project(world, siteOf(world, land.sTo[e]))
      if (b.front) {
        line(g, a.x, a.y, b.x, b.y, LANE, 0.45, true)
      }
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

function sizeClass(city: City): number {
  return city.size >= 40 ? 3 : city.size >= 4 ? 2 : city.size >= 0.3 ? 1 : 0
}

/* Cities by size and purpose, capitals crowned, ruins as dim crosses; on the night side they glow. Only the flicker of the lights moves between ticks. */
export function drawCities(g: GlobeView, world: BuiltWorld, s: WorldState, info: FrameInfo): void {
  const capitals = new Set(s.countries.filter((c) => c.ended < 0 && c.capital >= 0).map((c) => c.capital))
  const late = s.era >= ERA.space
  for (const city of s.cities) {
    const p = g.project(world, siteOf(world, city.region))
    if (!p.front) {
      continue
    }
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    if (city.diedAt >= 0) {
      if (info.view !== 'natural') {
        stamp(g, x - 1, y - 1, [0b101, 0b010, 0b101], 3, RUIN, info.view === 'cities' ? 0.9 : 0.5)
      }
      continue
    }
    const night = g.litAt(x, y) <= 0
    const flicker = 0.75 + 0.25 * Math.sin(info.time * 3 + city.id * 1.7)
    const k = sizeClass(city)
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
    const style = PURPOSE_STYLE[city.purpose]
    const hover = info.hoverCountry >= 0 && city.country !== info.hoverCountry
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
    if (capitals.has(city.id) && info.view === 'countries') {
      stamp(g, x - 3, y - 6, [0b1111111, ...CROWN.map((r) => (r << 1) | 0b1000001), 0b1111111], 7, OUTLINE, 0.7 * alpha)
      stamp(g, x - 2, y - 5, CROWN, 5, PURPOSE_STYLE[PURPOSE.capital].rgb, alpha)
    }
  }
}

export function cityAt(s: WorldState, region: number): City | undefined {
  const id = s.city[region]
  return id === NO_CITY ? undefined : s.cities.find((c) => c.id === id)
}
