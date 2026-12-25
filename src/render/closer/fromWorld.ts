import { hash32 } from '../../sim/rng'
import { BIOME } from '../../surface/biomes'
import { TERRAIN } from '../../surface/terrain'
import type { Climate, Surface } from '../../surface/types'
import { MODE, RUIN, SNAP, WORLD } from '../../systems/world/config'
import type { Land } from '../../systems/world/land'
import type { LandInput } from '../../systems/world/landInput'
import { cityById } from '../../systems/world/state'
import type { City, WorldState } from '../../systems/world/types'
import { siteOf as regionCell } from '../worldSite'
import { BLIGHT_NOW, CAUSE, FAMILY, PATCH_COLS, PATCH_ROWS, type CloserCity, type CloserSite } from './types'

/* The Closer view's record of a model city (design 5.6): the fields the model keeps (purpose, size, peak, eras, cause, builtOver) plus those the design derives (seed, style, damage), read from the world state without writing it. */
export interface WorldLook {
  surface: Surface
  climate: Climate
  input: LandInput
  land: Land
  massEarth: number
}

/* The people's style (design 5.1): from the life mode, then the world's mean temperature where they live (or its class), one family per world. */
export function familyOf(look: WorldLook): number {
  const land = look.land
  if (land.mode === MODE.under) {
    return FAMILY.deepglow
  }
  if (land.mode === MODE.shelf) {
    return FAMILY.tidewright
  }
  let t = 0
  let a = 0
  let tundra = 0
  for (const r of land.habList) {
    t += land.temp[r] * land.area[r]
    a += land.area[r]
  }
  for (let c = 0; c < look.climate.biome.length; c++) {
    if (land.hab[c] === 1 && (look.climate.biome[c] === BIOME.tundra || look.climate.biome[c] === BIOME.iceSheet)) {
      tundra++
    }
  }
  const mean = a > 0 ? t / a : 280
  const habCells = land.habList.reduce((n, r) => n + land.habCells[r], 0)
  if (mean > 305 || look.surface.cls === 'desert') {
    return FAMILY.sandcourt
  }
  if (mean < 265 || tundra > habCells * 0.5 || look.surface.cls === 'frozen') {
    return FAMILY.frostholm
  }
  return FAMILY.riverstone
}

/* Design 5.1: heavy (2.5 Earth masses or more) builds at 0.6 of the height, light (0.5 or less) at 1.4. */
export function gravityOf(massEarth: number): number {
  return massEarth >= 2.5 ? 0.6 : massEarth <= 0.5 ? 1.4 : 1
}

/* A keyed hue shift on roof and accent, up to 20 degrees either way, so two peoples of one family differ. */
export function hueOf(worldSeed: number, civ: number): number {
  return Math.round((hash32(hash32(worldSeed, civ), 0x68756521) / 4294967296) * 40 - 20)
}

/* The patch of land cells around a region's site; past a pole the last row repeats, with no river of its own. */
export function siteOf(look: WorldLook, region: number): CloserSite {
  const { input, land, surface, climate } = look
  const cols = input.cols
  const rows = input.rows
  const n = PATCH_COLS * PATCH_ROWS
  const site: CloserSite = { key: hash32(land.seed, region + 1), water: new Float32Array(n), rough: new Float32Array(n), river: new Uint8Array(n), cold: new Float32Array(n), sand: new Float32Array(n), shallow: new Float32Array(n), biome: new Uint8Array(n), down: new Int16Array(n).fill(-1) }
  const centre = Math.max(0, regionCell(land, region))
  const c0 = centre % cols
  const r0 = Math.floor(centre / cols)
  const index = new Map<number, number>()
  for (let j = 0; j < PATCH_ROWS; j++) {
    for (let i = 0; i < PATCH_COLS; i++) {
      const at = r0 + j - Math.floor(PATCH_ROWS / 2)
      const row = Math.max(0, Math.min(rows - 1, at))
      const col = (((c0 + i - Math.floor(PATCH_COLS / 2)) % cols) + cols) % cols
      const cell = row * cols + col
      const p = j * PATCH_COLS + i
      if (row === at) {
        index.set(cell, p)
      }
      const t = surface.terrain[cell]
      site.water[p] = input.water[cell] === 1 && input.hab[cell] === 0 ? 1 : 0
      site.shallow[p] = input.shallow[cell]
      site.biome[p] = climate.biome[cell]
      site.rough[p] = input.rough[cell] === 1 ? (t === TERRAIN.mountain ? 1 : 0.7) : 0
      site.river[p] = row === at && input.river[cell] >= 2 ? 1 : 0
      site.cold[p] = t === TERRAIN.snow || t === TERRAIN.ice || climate.biome[cell] === BIOME.iceSheet ? 1 : climate.biome[cell] === BIOME.tundra ? 0.6 : 0
      site.sand[p] = t === TERRAIN.dune || t === TERRAIN.beach || climate.biome[cell] === BIOME.hotDesert ? 1 : 0
    }
  }
  for (const [cell, p] of index) {
    const next = climate.downstream[cell]
    const q = next >= 0 ? index.get(next) : undefined
    if (site.river[p] === 1 && q !== undefined) {
      site.down[p] = q
    }
  }
  return site
}

function blightAt(s: WorldState, r: number, year: number): number {
  if (s.sickAt[r] >= 0 && year - s.sickAt[r] < WORLD.sickYears) {
    return BLIGHT_NOW.plague
  }
  return s.hungerAt[r] >= 0 && s.fedAt[r] < 0 ? BLIGHT_NOW.famine : BLIGHT_NOW.none
}

/* The era a world had reached when its Fall came: the Fall's own snapshot, or the last era picture before it (a look or a change of land is no era picture). */
export function fallEraOf(s: WorldState): number {
  if (s.fallAt < 0) {
    return -1
  }
  const at = s.snaps.era.filter((p) => p.year <= s.fallAt && p.kind !== SNAP.key && p.kind !== SNAP.land)
  const fall = at.filter((p) => p.kind === SNAP.fall).at(-1) ?? at.at(-1)
  return fall?.era ?? -1
}

/* The closer's cause of a city's ruin, by the model's RUIN code (the two lists differ from drowned on: the closer keeps impact at 7). */
const CAUSE_OF_RUIN: Readonly<Record<number, number>> = {
  [RUIN.none]: CAUSE.none,
  [RUIN.faded]: CAUSE.faded,
  [RUIN.war]: CAUSE.war,
  [RUIN.ended]: CAUSE.ended,
  [RUIN.starved]: CAUSE.starved,
  [RUIN.fall]: CAUSE.fall,
  [RUIN.plague]: CAUSE.plague,
  [RUIN.drowned]: CAUSE.drowned,
  [RUIN.iced]: CAUSE.iced,
  [RUIN.dried]: CAUSE.dried,
}

export function closerCityOf(look: WorldLook, s: WorldState, city: City, year: number, family = familyOf(look)): CloserCity {
  const capital = s.countries.some((c) => c.ended < 0 && c.capital === city.id)
  const dead = city.diedAt >= 0
  const below = city.builtOver >= 0 ? cityById(s, city.builtOver) : undefined
  const fallEra = !dead && s.fallAt >= 0 && city.founded < s.fallAt ? fallEraOf(s) : -1
  return {
    seed: hash32(hash32(s.seed, s.civ), city.id + 1),
    family,
    gravity: gravityOf(look.massEarth),
    hue: hueOf(s.seed, s.civ),
    purpose: city.purpose,
    origin: city.origin,
    capital,
    size: dead ? 0 : city.size,
    peak: city.peak,
    eraFounded: Math.min(city.eraFounded, city.eraNow),
    eraNow: city.eraNow,
    fallEra,
    cause: dead ? (CAUSE_OF_RUIN[city.cause] ?? CAUSE.faded) : 0,
    ruinAge: dead ? Math.max(0, year - city.diedAt) : 0,
    damage: dead ? 0 : Math.min(1, s.devast[city.region]),
    blight: dead ? BLIGHT_NOW.none : blightAt(s, city.region, year),
    under: below !== undefined && below.diedAt >= 0 ? { era: below.eraNow, peak: below.peak } : null,
    site: siteOf(look, city.region),
  }
}
