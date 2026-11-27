import { NONE, WORLD } from '../systems/world/config'
import { MARK, type PastWorld } from '../systems/world/snapshot'
import type { WorldMap, WorldTown } from './worldMap'

/* A home world as one of its snapshots holds it (LB-124 W4b, look back, design 7), as a map the Countries view paints: the owner of every region, fronts hatched and devastation scarred from the marks, and the towns and ruins of that year. Painted on the world's land as the page has it now, in today's colour of each country (the country table keeps the ended ones), with no war pairs (a snapshot keeps none) and no routes. */
const R = WORLD.regions
const SCAR = 0.5
let versions = 0

export interface PastCounts {
  countries: number
  cities: number
  ruins: number
}

export function pastCounts(past: PastWorld): PastCounts {
  const owners = new Set<number>()
  for (let r = 0; r < R; r++) {
    if (past.owner[r] !== NONE) {
      owners.add(past.owner[r])
    }
  }
  const ruins = past.towns.filter((t) => t.ruin).length
  return { countries: owners.size, cities: past.towns.length - ruins, ruins }
}

export function pastWorldMap(past: PastWorld, now: WorldMap): WorldMap {
  const land = now.land
  const ownerCell = new Uint8Array(land.cellRegion.length).fill(NONE)
  for (let cell = 0; cell < ownerCell.length; cell++) {
    const r = land.cellRegion[cell]
    if (land.hab[cell] === 1 && land.habitable[r] === 1) {
      ownerCell[cell] = past.owner[r]
    }
  }
  const front = new Uint8Array(R)
  const devast = new Float32Array(R)
  for (let r = 0; r < R; r++) {
    front[r] = past.marks[r] & MARK.front ? 1 : 0
    devast[r] = past.marks[r] & MARK.devast ? SCAR : 0
  }
  const towns: WorldTown[] = past.towns.map((t, i) => ({ id: i, region: t.region, cell: land.site[t.region], size: t.size, era: t.era, purpose: t.purpose, ruin: t.ruin, capital: t.capital, country: t.ruin ? NONE : past.owner[t.region], diedAt: t.ruin ? past.year : -1 }))
  const counts = pastCounts(past)
  return {
    version: --versions,
    civ: now.civ,
    seed: now.seed,
    era: past.era,
    stage: past.stage,
    land,
    ownerCell,
    colour: now.colour,
    devast,
    front,
    wars: new Set(),
    towns,
    routes: [],
    countries: now.countries,
    cities: [],
    alive: counts.countries,
    living: counts.cities,
    ruins: counts.ruins,
    warList: [],
  }
}
