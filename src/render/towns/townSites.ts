import { CIV_KIND, CIV_SHADE_BASE, CIV_SHADE_SCORCH } from '../../surface/biomes'
import { civMarksOf, type CivMarks } from '../../surface/markedLand'
import { cellHash } from '../../surface/lifePaint'
import type { Climate } from '../../surface/types'
import { STAGE } from '../../systems/civ/config'
import { ERA, MODE } from '../../systems/world/config'
import type { WorldMap, WorldRoute, WorldTown } from '../worldMap'
import { mainRoads, sizeClass } from '../worldRoads'
import { ERA_OF_STAGE, LEAST_GRADE, LIGHT, MOST_GRADE, ROAD_CLASS, ROAD_STEP, SCATTER_SALT, SCATTER_SIZE, SITES_KEPT } from './towns.constants'
import { siteAt, type TownSite } from './townSite'

/* The towns whose lights a globe shows (LB-134): the real ones where the page holds the world's map (render/worldMap.ts), else a scatter over the cells its picture gives the people. The same towns give the same object, so a globe can tell when they changed. */
export interface TownSites {
  sites: readonly TownSite[]
  /* The lights along the roads, three numbers each, with the ground under them (turns round and share down), and each one's place on its road. */
  roads: Float32Array
  under: Float32Array
  places: Uint16Array
  /* Towns that stand on the water. */
  afloat: boolean
}

const NO_ROADS = new Float32Array(0)
const NO_PLACES = new Uint16Array(0)
const byKey = new Map<string, TownSites>()
const ofMap = new WeakMap<WorldMap, TownSites>()
const ofShade = new WeakMap<Uint8Array, TownSites | null>()

export function eraOfStage(stage: number): number {
  return ERA_OF_STAGE[stage] ?? ERA.industrial
}

const gradeOf = (size: number): number => Math.max(LEAST_GRADE, Math.min(MOST_GRADE, Math.round(Math.log2(Math.max(1e-3, size)))))

export function townsStanding(map: WorldMap): readonly WorldTown[] {
  return map.land.mode === MODE.under ? [] : map.towns.filter((town) => !town.ruin)
}

/* The roads between large towns, from the industrial age on. */
function litRoads(map: WorldMap, standing: readonly WorldTown[]): readonly WorldRoute[] {
  if (map.era < ERA.industrial) {
    return []
  }
  const large = new Set(standing.filter((t) => sizeClass(t.size) >= ROAD_CLASS).map((t) => t.cell))
  return mainRoads(map).filter((road) => !road.lane && large.has(road.a) && large.has(road.b))
}

function roadLights(roads: readonly WorldRoute[], sites: ReadonlyMap<number, TownSite>): Pick<TownSites, 'roads' | 'under' | 'places'> {
  const at: number[] = []
  const under: number[] = []
  const places: number[] = []
  for (const road of roads) {
    const a = sites.get(road.a) as TownSite
    const b = sites.get(road.b) as TownSite
    const arc = Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)))
    const n = Math.floor(arc / ROAD_STEP)
    for (let k = 1; k < n; k++) {
      const p = Math.sin(arc * (1 - k / n)) / Math.sin(arc)
      const q = Math.sin((arc * k) / n) / Math.sin(arc)
      const x = p * a.x + q * b.x
      const y = p * a.y + q * b.y
      const z = p * a.z + q * b.z
      at.push(x, y, z)
      under.push(Math.atan2(z, x) / (2 * Math.PI), 0.5 - Math.asin(Math.max(-1, Math.min(1, y))) / Math.PI)
      places.push(k)
    }
  }
  return { roads: Float32Array.from(at), under: Float32Array.from(under), places: Uint16Array.from(places) }
}

/* The towns that stand on the map, which may be none. */
function fromMap(map: WorldMap): TownSites {
  const { cols, rows, mode } = map.land
  const standing = townsStanding(map)
  const roads = litRoads(map, standing)
  const key = `${map.seed}|${cols}|${mode}|${map.era}|${standing.map((t) => `${t.cell}:${gradeOf(t.size)}:${sizeClass(t.size)}:${t.era}`).join(' ')}|${roads.map((r) => `${r.a}-${r.b}`).join(' ')}`
  let hit = byKey.get(key)
  if (hit === undefined) {
    const sites = standing.map((t) => siteAt(t.cell, cols, rows, sizeClass(t.size), gradeOf(t.size), Math.max(t.era, map.era), LIGHT.core, map.seed))
    hit = { sites, ...roadLights(roads, new Map(sites.map((s) => [s.cell, s]))), afloat: mode === MODE.shelf }
  }
  byKey.delete(key)
  byKey.set(key, hit)
  if (byKey.size > SITES_KEPT) {
    byKey.delete(byKey.keys().next().value as string)
  }
  return hit
}

const kindOf = (code: number): number => (code >= CIV_SHADE_BASE && code < CIV_SHADE_SCORCH ? (code - CIV_SHADE_BASE) % 4 : CIV_KIND.land)

/* A town stands on a lit cell that outranks the lit cells about it, so they keep apart, and a people that spreads adds towns where it comes. */
function scattered(shade: Uint8Array, { civ }: CivMarks, cols: number, rows: number, seed: number): TownSites | null {
  if (civ.ice || civ.stage === STAGE.ended) {
    return null
  }
  const era = eraOfStage(civ.stage)
  const rank = Float32Array.from(shade, (code, cell) => (kindOf(code) === CIV_KIND.land ? -1 : cellHash(seed ^ SCATTER_SALT, cell) + (kindOf(code) === CIV_KIND.bright ? 1 : 0)))
  const sites: TownSite[] = []
  for (let cell = 0; cell < shade.length; cell++) {
    const mine = rank[cell]
    if (mine < 0) {
      continue
    }
    const col = cell % cols
    const row = (cell - col) / cols
    let first = true
    for (let k = 0; k < 9 && first; k++) {
      const r = row + Math.floor(k / 3) - 1
      first = k === 4 || r < 0 || r >= rows || rank[r * cols + ((col + (k % 3) - 1 + cols) % cols)] <= mine
    }
    if (first) {
      const kind = kindOf(shade[cell])
      const h = cellHash(seed ^ (SCATTER_SALT + 1), cell)
      const [least, more] = civ.colony ? SCATTER_SIZE.colony : kind === CIV_KIND.bright ? SCATTER_SIZE.bright : SCATTER_SIZE.other
      const size = least + more * (civ.colony ? h : h * h)
      sites.push(siteAt(cell, cols, rows, sizeClass(size), gradeOf(size), era, kind === CIV_KIND.dim ? LIGHT.dim : LIGHT.core, seed))
    }
  }
  return { sites, roads: NO_ROADS, under: NO_ROADS, places: NO_PLACES, afloat: true }
}

/* The map that decides where the towns stand. One that began in the star age keeps no cities, not even ruins, though its people fill the land: they are read from its paint instead. */
export function townMapOf(map: WorldMap | null): WorldMap | null {
  return map !== null && map.era > ERA.space && map.towns.length === 0 ? null : map
}

/* The towns of a world as it is now, by its map wherever the page holds one, an empty one too; part way through a change, those of the state it is changing to. */
export function townSitesOf(climate: Climate | undefined, held: WorldMap | null, cols: number, rows: number, seed: number): TownSites | null {
  const map = townMapOf(held)
  if (map !== null) {
    let hit = ofMap.get(map)
    if (hit === undefined) {
      hit = fromMap(map)
      ofMap.set(map, hit)
    }
    return hit
  }
  let last = climate
  while (last?.mix !== undefined) {
    last = last.mix.b.climate
  }
  const marks = last === undefined ? undefined : civMarksOf(last.shade)
  if (last === undefined || marks === undefined) {
    return null
  }
  let hit = ofShade.get(last.shade)
  if (hit === undefined) {
    hit = scattered(last.shade, marks, cols, rows, seed)
    ofShade.set(last.shade, hit)
  }
  return hit
}
