import { ruin } from './cities'
import { LOG, NO_CITY, NONE, RUIN, SNAP, WORLD } from './config'
import { endCountry, setOwner } from './countries'
import type { Land } from './land'
import { takeSnapshot } from './snapshot'
import { addLog } from './state'
import type { City, WorldState } from './types'

const R = WORLD.regions
const KINDS = 3
const lostCells = new Int32Array(R * KINDS)

function causeOfCell(to: Land, cell: number): number {
  return to.frozen[cell] === 1 ? RUIN.iced : to.water[cell] === 1 ? RUIN.drowned : RUIN.dried
}

/* Both lands are cell-for-cell the same grid (the map size is fixed and the partition depends on the seed alone). Per region, how many of the cells that were home and are not any more became ice, sea and bare ground (a pass over the cells, once a change). Regions keep their shapes because the partition depends on the seed alone. */
function tallyLost(from: Land, to: Land): void {
  lostCells.fill(0)
  for (let cell = 0; cell < from.hab.length; cell++) {
    if (from.hab[cell] === 1 && to.hab[cell] !== 1) {
      const cause = causeOfCell(to, cell)
      lostCells[from.cellRegion[cell] * KINDS + (cause === RUIN.iced ? 0 : cause === RUIN.drowned ? 1 : 2)]++
    }
  }
}

const CAUSES = [RUIN.iced, RUIN.drowned, RUIN.dried] as const

/* Why a town is lost: what its site cell became, or, when the site is still home but its region fell below the floor, what most of the region's lost cells became (ties: ice, sea, bare ground). */
function causeOfTown(from: Land, to: Land, city: City): number {
  const site = from.site[city.region]
  if (site >= 0 && from.hab[site] === 1 && to.hab[site] !== 1) {
    return causeOfCell(to, site)
  }
  let best = 0
  for (let k = 1; k < KINDS; k++) {
    if (lostCells[city.region * KINDS + k] > lostCells[city.region * KINDS + best]) {
      best = k
    }
  }
  return CAUSES[best]
}

function siteLost(from: Land, to: Land, city: City): boolean {
  const site = from.site[city.region]
  return to.habitable[city.region] !== 1 || (site >= 0 && to.hab[site] !== 1)
}

/* The land under a running world changed (design 3.1, slice A): the world's region arrays are re-read on the new land at `year`. A region's people scale by the new habitable area over the old (never above 1: land that opens is left empty); a town whose site is no longer home becomes a ruin of the cause the site shows (drowned, iced or dried); a region with no habitable area is given up: its people, farms and owner go, and a country left with no region ends at once with cause countryFell. The remap always runs; a log row (landChanged: towns lost, regions given up) and a picture on the new land are written only when `loud` (the class, wet or bare state changed) or the remap had an effect on towns or regions, so a temperature-bucket flip from a star's ageing that changes nothing leaves no trace. A pure function of the world and the two lands. */
export function remapLand(s: WorldState, from: Land, to: Land, year: number, loud = false): void {
  tallyLost(from, to)
  const held = s.countries.map((c) => c.ended < 0 && c.regions > 0)
  let towns = 0
  for (const city of s.cities) {
    if (city.diedAt < 0 && siteLost(from, to, city)) {
      ruin(s, city, year, causeOfTown(from, to, city))
      towns++
    }
  }
  let given = 0
  let opened = 0
  for (let r = 0; r < R; r++) {
    const before = from.habitable[r] === 1 ? from.area[r] : 0
    const after = to.habitable[r] === 1 ? to.area[r] : 0
    opened += before === 0 && after > 0 ? 1 : 0
    if (after === 0) {
      given += before > 0 ? 1 : 0
      if (s.owner[r] !== NONE || s.member[r] !== NONE) {
        setOwner(s, r, NONE)
      }
      s.pop[r] = 0
      s.devast[r] = 0
      s.settled[r] = 0
      s.city[r] = NO_CITY
      continue
    }
    if (before > 0 && after < before) {
      s.pop[r] *= after / before
    }
  }
  for (const c of s.countries) {
    if (held[c.id] && c.ended < 0 && c.regions <= 0) {
      endCountry(s, c, year, LOG.countryFell)
    }
  }
  s.cache.settledVer++
  s.cache.harmDirty = true
  if (loud || towns > 0 || given > 0 || opened > 0) {
    addLog(s, year, LOG.landChanged, towns, given)
    takeSnapshot(s, to, SNAP.land, year)
  }
}
