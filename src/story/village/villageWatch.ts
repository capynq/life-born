import { WorldLands } from '../../app/worldLands'
import { WorldWatch, type WorldPlace, type WorldRow, type WorldWatchSource } from '../../app/worldWatch'
import { hueOf } from '../../render/closer/fromWorld'
import { buildWorldMap, type WorldMap, type WorldTown } from '../../render/worldMap'
import { traitsOf } from '../../systems/civ/draws'
import { MODE } from '../../systems/world/config'
import type { Land } from '../../systems/world/land'
import type { WorldDetail } from '../../worker/worldTables'
import type { People, Village } from './village'
import { WORLD_WAR_COLUMNS, WORLD_WAR_NAMES } from '../../features/worlds/frame'
import { WORLD } from '../../systems/world/config'
import { NEARS } from '../land/aboard/steer/steer.constants'
import { WATCH_MS } from './village.constants'

/* The year in which a people rose; null where nothing tells. */
export type BornIn = (civ: number) => number | null

const villageOf = ({ region: id, cell, size, purpose }: WorldTown, era: number): Village => ({ id, cell, size, era, purpose })

function leanOf(seed: number, civ: number, born: number | null): number {
  if (born === null) {
    return 0
  }
  const { drive, caution } = traitsOf(seed, civ, born)
  return drive - caution
}

/* The year it is on that world, and when its people rose. */
export interface When {
  year: number
  bornIn?: BornIn
}

/* Follows the one world she stands on: its people, their towns and what is left of those that fell, as the sim keeps them. */
export class VillageWatch {
  private readonly watch: WorldWatch
  private readonly lands: WorldLands
  private place = ''
  private tick = 0
  private stamp = -1
  private readAt = -Infinity
  /* The year the next ruin is gone. */
  private fades = Infinity
  private people: People | null = null

  constructor(source: WorldWatchSource, private readonly seed: number) {
    this.watch = new WorldWatch(source)
    this.lands = new WorldLands(seed)
  }

  /* Asked each frame. Null while nothing is known yet: a people is born some years before its first villages stand. */
  look(place: WorldPlace | null, nowMs: number, when: When): People | null {
    const key = place === null ? '' : `${place.sysId}:${place.slot}`
    if (key !== this.place) {
      this.place = key
      this.people = null
      this.stamp = -1
      this.readAt = -Infinity
      this.fades = Infinity
      this.watch.pin(place)
    }
    this.watch.sync(-1, place)
    this.tick++
    if (place !== null && (this.people === null || ((this.watch.detailStamp !== this.stamp || when.year > this.fades) && nowMs - this.readAt > WATCH_MS))) {
      this.read(place, nowMs, when)
    }
    return this.people
  }

  /* A people lives there or has lived there. */
  isKnown({ sysId, slot }: WorldPlace): boolean {
    return this.watch.rowOf(sysId, slot) !== null
  }

  /* The newest word of any world. */
  rowOf(sysId: number, slot: number): WorldRow | null {
    return this.watch.rowOf(sysId, slot)
  }

  private read({ sysId, slot }: WorldPlace, nowMs: number, { year, bornIn = () => null }: When): void {
    const row = this.watch.rowOf(sysId, slot)
    const detail = this.watch.detailOf(sysId, slot)
    const land = row === null || detail === null ? null : this.lands.landOf(row, this.tick)
    if (row !== null && detail !== null && land !== null && row.stage > 0) {
      this.stamp = this.watch.detailStamp
      this.readAt = nowMs
      const { fades, ...people } = peopleOf(row, detail, land, year)
      this.fades = fades
      this.people = { ...people, lean: leanOf(this.seed, row.civ, bornIn(row.civ)) }
    }
  }
}

const WAR = { end: WORLD_WAR_NAMES.indexOf('end'), push: WORLD_WAR_NAMES.indexOf('push'), pushAt: WORLD_WAR_NAMES.indexOf('pushAt') } as const

/* Where the wars that go on have lately taken a town. */
function strifeOf(wars: Float64Array, year: number): ReadonlySet<number> {
  const all = new Set<number>()
  for (let o = 0; o < wars.length; o += WORLD_WAR_COLUMNS) {
    if (wars[o + WAR.end] < 0 && wars[o + WAR.push] >= 0 && year - wars[o + WAR.pushAt] < NEARS.war) {
      all.add(wars[o + WAR.push])
    }
  }
  return all
}

/* The towns that stand, and the ruins until they have weathered away. Those of a people under the sea are not on this ground, and no town of one that is gone for ever still stands. `fades`: the year the next ruin is gone. */
export function peopleOf(row: WorldRow, detail: WorldDetail, land: Land, year: number): Omit<People, 'lean'> & { fades: number } {
  const { towns }: WorldMap = buildWorldMap({ civ: row.civ, rec: row.rec, seed: land.seed, era: row.era, stage: row.stage, regions: detail.regions, countries: detail.countries, cities: detail.cities, wars: detail.wars }, land)
  const dry = land.mode === MODE.under ? [] : towns
  const fallen = dry.filter((t) => t.ruin && year - t.diedAt < WORLD.ruinFadeYears)
  const { mode, habList, temp, area, hab, habCells } = land
  return {
    seed: land.seed, hue: hueOf(land.seed, row.civ), land: { mode, habList, temp, area, hab, habCells },
    villages: row.ended >= 0 ? [] : dry.filter((t) => !t.ruin).map((t) => villageOf(t, row.era)), ruins: fallen.map((t) => villageOf(t, t.era)),
    strife: strifeOf(detail.wars, year),
    fades: fallen.reduce((first, t) => Math.min(first, t.diedAt + WORLD.ruinFadeYears), Infinity),
  }
}
