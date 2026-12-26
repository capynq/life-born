import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS, CIV_SHIP_COLUMNS } from '../../../features/civs/frame'
import type { LifeRow } from '../../../features/life/frame'
import { ERA } from '../../../systems/world/config'
import type { WorldRow } from '../../../app/worldWatch'
import type { FrameData } from '../../../worker/protocol'
import { AGE, ageOfEra, HERE, type Age, type Night, type Omen } from '../../land/aboard/steer/night'
import { AGES, ENDS, LASTS, NEARS } from '../../land/aboard/steer/steer.constants'
import { SLEEP } from '../../land/aboard/aboard.constants'
import { COLONY_AT, CIV_AT, HIT, LOSSES, SHIP_AT } from '../play.constants'

/* The star of a frame and what is read of it for a sleeper. */
export interface Sky {
  frame: FrameData
  starId: number
  sysId: number
  life: readonly LifeRow[]
  slots: readonly number[]
  rowOf(slot: number): WorldRow | null
}

/* Which slot of this star each people has its seat on: its birth world for as long as it has not moved. */
function homesOf({ civRows: rows }: FrameData, starId: number): Map<number, number> {
  const homes = new Map<number, number>()
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    const lostIt = rows[o + CIV_AT.lostAt] >= 0 && rows[o + CIV_AT.lostSlot] === rows[o + CIV_AT.seatSlot]
    if (rows[o + CIV_AT.seatHost] === starId && rows[o + CIV_AT.seatSlot] >= 0 && !lostIt) {
      homes.set(rows[o], rows[o + CIV_AT.seatSlot])
    }
  }
  return homes
}

const eased = (x: number): number => (x < AGES.sure ? Math.max(0, x) : 1 - (1 - AGES.sure) * Math.exp(-(x - AGES.sure) / (1 - AGES.sure)))

/* The age of a world and how near the next one seems: by its life, or by the years since this age of its people began. */
function ageOf(slot: number, { frame: { worldYear }, life, rowOf }: Sky, since: number): Age {
  const row = rowOf(slot)
  const rung = life.find((k) => k.slot === slot)?.rung ?? 0
  if (row === null || row.ended >= 0) {
    return { at: rung > 0 ? AGE.life : AGE.bare, near: rung / AGES.rungs }
  }
  const at = ageOfEra(row.era)
  const lasts = LASTS[at]
  return { at, near: lasts === undefined ? 0 : eased((worldYear - since) / lasts) }
}

/* The year this age of a people began, as far as the frame can tell: its stage began then or, for a later age of the same stage, about so long before. */
function begunIn({ civRows: rows, worldYear }: FrameData, civ: number, age: number): number {
  let since = worldYear
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    since = rows[o] === civ ? rows[o + CIV_AT.stageYear] : since
  }
  const before = age === AGE.kingdom ? LASTS[AGE.village]! : age === AGE.early ? LASTS[AGE.village]! + LASTS[AGE.kingdom]! : 0
  return Math.min(worldYear, since + before)
}

/* What became of a people that is not on its world any more: they live on another one or among the stars, or nobody is left of them. One that only moved its seat has lost nothing. */
function lossOf({ civRows: rows, worldYear }: FrameData, starId: number, civ: number, slot: number): Omen | null {
  const key = `lost:${civ}:${worldYear}`
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    if (rows[o] === civ) {
      const seat = rows[o + CIV_AT.seatSlot]
      const to = rows[o + CIV_AT.seatHost] === starId && seat >= 0 && seat !== slot ? seat : undefined
      return rows[o + CIV_AT.lostAt] >= 0 && rows[o + CIV_AT.lostSlot] === slot ? { what: 'moved', key, slot, grave: true, to } : null
    }
  }
  return { what: 'ruin', key, slot, grave: true }
}

/* What a sleeper by this star hears of, frame by frame. */
export class NightNews {
  private homes: ReadonlyMap<number, number> = new Map()
  /* The star they are of, or -1. */
  private star = -1
  /* The peoples that were lost while he was at this star, the latest last. */
  private lost: Omen[] = []
  /* The age each world was last seen in, and the year that age began. */
  private readonly ages = new Map<number, { civ: number; at: number; since: number }>()

  /* Once for each new frame. */
  look({ frame, starId, slots, rowOf }: Sky): void {
    if (starId !== this.star) {
      this.ages.clear()
    }
    for (const slot of slots) {
      const row = rowOf(slot)
      const was = this.ages.get(slot)
      const at = row === null ? AGE.bare : ageOfEra(row.era)
      if (row !== null && (was?.at !== at || was.civ !== row.civ)) {
        this.ages.set(slot, { civ: row.civ, at, since: was?.civ === row.civ ? frame.worldYear : begunIn(frame, row.civ, at) })
      }
    }
    const homes = homesOf(frame, starId)
    if (starId !== this.star) {
      this.homes = homes
      this.star = starId
      this.lost = []
    }
    for (const [civ, slot] of this.homes) {
      const loss = homes.get(civ) === slot ? null : lossOf(frame, starId, civ, slot)
      if (loss !== null) {
        this.lost = [...this.lost, loss].slice(-LOSSES)
      }
    }
    this.homes = homes
  }

  /* `slot` is the world he lies on, -1 on a moon; `turns` the years until each world he would miss is lost, `end` those until the star goes out. */
  of(slot: number, sky: Sky, turns: ReadonlyMap<number, number>, end: number | null = null): Night {
    const omens = [...this.lost, ...falls(sky), ...lives(slot, sky), ...guests(slot, sky), ...strikes(sky), ...darkens(slot, sky, end)].map((k) => (k.slot === slot ? { ...k, slot: HERE } : k))
    const hot = [...turns].find(([, years]) => Math.abs(years - SLEEP.brink) < NEARS.hot)?.[0]
    return { age: slot < 0 ? { at: AGE.bare, near: 0 } : ageOf(slot, sky, this.ages.get(slot)?.since ?? sky.frame.worldYear), omens, hot: hot === undefined ? null : hot === slot ? HERE : hot, end }
  }
}

/* A whole age of a world's people broken down. */
function falls({ rowOf, slots, frame: { worldYear } }: Sky): Omen[] {
  return slots.flatMap((slot): Omen[] => {
    const row = rowOf(slot)
    return row === null || row.ended >= 0 || row.fallAt < 0 || worldYear - row.fallAt > NEARS.fall ? [] : [{ what: 'fall', key: `fall:${slot}:${row.fallAt}`, slot, grave: true }]
  })
}

/* Life and peoples on the other worlds of the star. */
function lives(here: number, { life, rowOf }: Sky): Omen[] {
  return life.filter(({ slot, rung }) => slot !== here && rung > 0).flatMap(({ slot }): Omen[] => {
    const row = rowOf(slot)
    const lived = row !== null && row.ended < 0 && row.era >= ERA.villages
    return [{ what: 'life', key: `life:${slot}`, slot, grave: false }, ...(lived ? [{ what: 'folk', key: `folk:${slot}:${row.civ}`, slot, grave: false } as const] : [])]
  })
}

/* Strangers who have a light at this star, or whose ship comes to it. */
function guests(here: number, { frame, starId, sysId }: Sky): Omen[] {
  const { civLights: lights, civShips: ships, civRows: rows, worldYear } = frame
  const own = new Set<number>()
  for (let o = 0; o < rows.length; o += CIV_ROW_COLUMNS) {
    if (rows[o + CIV_AT.homeHost] === starId) {
      own.add(rows[o])
    }
  }
  const come: Omen[] = []
  const add = (civ: number, slot: number): void => {
    if (!own.has(civ)) {
      come.push({ what: 'ship', key: `ship:${civ}`, slot, grave: false })
    }
  }
  for (let o = 0; o < lights.length; o += CIV_LIGHT_COLUMNS) {
    if (lights[o + COLONY_AT.host] === starId) {
      add(lights[o + COLONY_AT.civ], lights[o + COLONY_AT.slot] < 0 ? here : lights[o + COLONY_AT.slot])
    }
  }
  for (let o = 0; o < ships.length; o += CIV_SHIP_COLUMNS) {
    if (ships[o + SHIP_AT.to] === sysId && ships[o + SHIP_AT.arrive] - worldYear < NEARS.ship) {
      add(ships[o + SHIP_AT.civ], here)
    }
  }
  return come
}

/* The star is about to go out. */
const darkens = (here: number, { starId }: Sky, end: number | null): Omen[] => ENDS.filter((before) => end !== null && end <= before + NEARS.end).map((before) => ({ what: 'ends', key: `ends:${starId}:${before}`, slot: here, grave: true }))

/* A great rock that has struck a world with life. */
function strikes({ frame, starId, life }: Sky): Omen[] {
  const index = frame.id.subarray(0, frame.count).indexOf(starId)
  const hit = index < 0 ? 0 : frame.sysHit[index]
  const slot = hit & HIT.slot
  return (hit & HIT.great) === 0 || !life.some((k) => k.slot === slot && k.rung > 0) ? [] : [{ what: 'rock', key: `hit:${hit}`, slot, grave: true }]
}
