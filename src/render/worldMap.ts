import { WORLD_CITY_COLUMNS, WORLD_CITY_NAMES, WORLD_COUNTRY_COLUMNS, WORLD_COUNTRY_NAMES, WORLD_REGION_COLUMNS, WORLD_WAR_COLUMNS, WORLD_WAR_NAMES } from '../features/worlds/frame'
import { ERA, NONE, NO_CITY, WORLD } from '../systems/world/config'
import type { Land } from '../systems/world/land'
import { cityName, countryName } from '../systems/world/names'
import { ruinShown } from '../systems/world/ruins'
import { ROUTE, routesOf } from '../systems/world/routes'
import { createWorldState } from '../systems/world/state'
import type { City, Country, War, WorldState } from '../systems/world/types'
import { frontRegions } from '../systems/world/wars'
import { siteOf } from './worldSite'

/* What a home world's globe draws in its Countries and Cities views (LB-124 W4), read from the watched world's detail on the page's own copy of the sim's land: the owner of every habitable cell, the fronts of the wars, the towns and the routes between them. Built once per detail (its stamp) and never written by a reader. */
export interface WorldTown {
  id: number
  region: number
  /* The town's site cell on the land grid. */
  cell: number
  size: number
  era: number
  purpose: number
  ruin: boolean
  capital: boolean
  country: number
  diedAt: number
}

/* A ruin an earlier record of this world left (worldEarlierRuins): `diedAt` is the year it fell, or the latest year it is known to have still stood. */
export type EarlierRuin = Pick<WorldTown, 'region' | 'size' | 'era' | 'purpose' | 'diedAt'>

export interface WorldRoute {
  a: number
  b: number
  lane: boolean
}

export interface WorldMap {
  /* Bumps on every rebuild: the globe's sprite cache keys on it. */
  version: number
  /* The people (its names and seeds) and the world record it was built from (the look-back and the war book key on the record: a people that lost its world and came back has a second one). */
  civ: number
  rec: number
  seed: number
  era: number
  stage: number
  land: Land
  /* Per land cell: the owning country's id, NONE for sea, unclaimed land and specks too small to own. */
  ownerCell: Uint8Array
  /* Per country id: its colour slot. */
  colour: Uint8Array
  devast: Float32Array
  /* Per region: its owner (NONE for none) and the civ year it was last taken in a war (-1 for never). */
  owner: Uint8Array
  takenAt: Float64Array
  front: Uint8Array
  /* Per region: 1 while its fields starve in a running famine (struck and not yet fed again). */
  starving: Uint8Array
  /* Pairs at war, as a * 256 + b both ways. */
  wars: Set<number>
  towns: WorldTown[]
  /* The ruins of the records before a resettled world's own, drawn under its towns. Apart from `towns`: they have no city row, so no name and no city view. */
  earlier?: readonly WorldTown[]
  routes: WorldRoute[]
  countries: Country[]
  cities: City[]
  alive: number
  living: number
  /* Its own ruins and the earlier records'. */
  ruins: number
  warList: War[]
}

const R = WORLD.regions

function rowsOf<T>(table: Float64Array, names: readonly (keyof T)[], width: number): T[] {
  const out: T[] = []
  for (let o = 0; o + width <= table.length; o += width) {
    const item = {} as Record<keyof T, number>
    names.forEach((name, k) => (item[name] = table[o + k]))
    out.push(item as T)
  }
  return out
}

let versions = 0

/* The page's world state for the pure readers (fronts, routes, names): only the fields they read are filled. */
function stateOf(seed: number, civ: number, era: number, regions: Float64Array, countries: Country[], cities: City[], wars: War[]): WorldState {
  const s = createWorldState(seed, civ)
  s.era = era
  for (let r = 0; r < R; r++) {
    const o = r * WORLD_REGION_COLUMNS
    s.owner[r] = regions[o] ?? NONE
    s.city[r] = regions[o + 4] ?? NO_CITY
  }
  s.countries = countries
  s.cities = cities
  s.wars = wars
  return s
}

export interface WorldMapInput {
  civ: number
  /* The world record's id; absent reads as the civ id (a people's first record). */
  rec?: number
  seed: number
  era: number
  stage: number
  regions: Float64Array
  countries: Float64Array
  cities: Float64Array
  wars: Float64Array
  /* The civ year, set for an ended world: its ruins older than ruinShown allows are not drawn or counted. A living world leaves it out and keeps every ruin. */
  fadeYear?: number
  earlier?: readonly EarlierRuin[]
}

export function buildWorldMap(input: WorldMapInput, land: Land): WorldMap {
  const countries = rowsOf<Country>(input.countries, WORLD_COUNTRY_NAMES, WORLD_COUNTRY_COLUMNS)
  const cities = rowsOf<City>(input.cities, WORLD_CITY_NAMES, WORLD_CITY_COLUMNS)
  const wars = rowsOf<War>(input.wars, WORLD_WAR_NAMES, WORLD_WAR_COLUMNS)
  const s = stateOf(input.seed, input.civ, input.era, input.regions, countries, cities, wars)
  const colour = new Uint8Array(256)
  for (const c of countries) {
    colour[c.id & 255] = c.colour
  }
  const ownerCell = new Uint8Array(land.cellRegion.length).fill(NONE)
  for (let cell = 0; cell < ownerCell.length; cell++) {
    const r = land.cellRegion[cell]
    if (land.hab[cell] === 1 && land.habitable[r] === 1) {
      ownerCell[cell] = s.owner[r]
    }
  }
  const devast = new Float32Array(R)
  const takenAt = new Float64Array(R)
  const starving = new Uint8Array(R)
  for (let r = 0; r < R; r++) {
    const o = r * WORLD_REGION_COLUMNS
    devast[r] = input.regions[o + 3] ?? 0
    takenAt[r] = input.regions[o + 5] ?? -1
    starving[r] = (input.regions[o + 7] ?? -1) >= 0 && (input.regions[o + 8] ?? -1) < 0 ? 1 : 0
  }
  const front = new Uint8Array(R)
  frontRegions(s, land, front)
  const warSet = new Set<number>()
  for (const w of wars) {
    warSet.add(w.a * 256 + w.b)
    warSet.add(w.b * 256 + w.a)
  }
  const capitals = new Set(countries.filter((c) => c.ended < 0 && c.capital >= 0).map((c) => c.capital))
  const towns: WorldTown[] = cities.map((c) => ({ id: c.id, region: c.region, cell: siteOf(land, c.region), size: c.diedAt >= 0 ? c.peak : c.size, era: c.eraNow, purpose: c.purpose, ruin: c.diedAt >= 0, capital: c.diedAt < 0 && capitals.has(c.id), country: c.country, diedAt: c.diedAt })).filter((t) => t.cell >= 0 && (input.fadeYear === undefined || !t.ruin || ruinShown(t.diedAt, input.fadeYear)))
  const earlier: WorldTown[] = (input.earlier ?? []).map((r, k) => ({ ...r, id: -1 - k, cell: siteOf(land, r.region), ruin: true, capital: false, country: NONE })).filter((t) => t.cell >= 0)
  const routes: WorldRoute[] = []
  if (input.era >= ERA.villages) {
    const graph = routesOf(s, land, input.era)
    for (const r of land.habList) {
      for (let e = graph.start[r]; e < graph.start[r + 1]; e++) {
        const t = graph.to[e]
        if (t > r) {
          routes.push({ a: land.site[r], b: land.site[t], lane: graph.kind[e] === ROUTE.lane })
        }
      }
    }
  }
  const living = towns.filter((t) => !t.ruin).length
  return {
    version: ++versions,
    civ: input.civ,
    rec: input.rec ?? input.civ,
    seed: input.seed,
    era: input.era,
    stage: input.stage,
    land,
    ownerCell,
    colour,
    devast,
    owner: s.owner,
    takenAt,
    front,
    starving,
    wars: warSet,
    towns,
    earlier,
    routes,
    countries,
    cities,
    alive: countries.filter((c) => c.ended < 0).length,
    living,
    ruins: towns.length - living + earlier.length,
    warList: wars,
  }
}

export function atWar(map: WorldMap, a: number, b: number): boolean {
  return map.wars.has(a * 256 + b)
}

export function countryOf(map: WorldMap, id: number): Country | undefined {
  const c = map.countries[id]
  return c !== undefined && c.id === id ? c : map.countries.find((k) => k.id === id)
}

export function countryNameOf(map: WorldMap, id: number): string {
  const c = countryOf(map, id)
  return c === undefined ? '' : countryName(map.seed, map.civ, c, map.era)
}

export function townNameOf(map: WorldMap, town: WorldTown): string {
  const city = map.cities.find((c) => c.id === town.id)
  return city === undefined ? '' : cityName(map.seed, map.civ, city)
}

/* The living countries, largest first. */
export function countriesBySize(map: WorldMap): Country[] {
  return map.countries.filter((c) => c.ended < 0).sort((a, b) => b.regions - a.regions || a.id - b.id)
}
