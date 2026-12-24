import type { WorldMap } from '../render/worldMap'
import { BRIGHT_WARS, FADE_MS, MIN_SHOWN_MS, STEP_HZ } from '../render/worldWar.constants'
import { foughtRegion, NO_WAR, warPlace, warSides, type WarLook, type WarMark } from '../render/worldWar'
import { battleCell } from '../render/worldWarBand'

/* The watched home world's wars as the page saw them (LB-133): fed each map the page builds from the sim's detail, it keeps when each war was first seen and when its row went. A first map, another people or a new land starts over. Only marks are made here; the map is never written. */
interface Seen {
  a: number
  b: number
  start: number
  sides: [number, number]
  region: number
  cell: number
  fought: boolean
  firstAt: number
  endAt: number
}

const keyOf = (a: number, b: number, start: number): string => `${a}:${b}:${start}`

export class WorldWarBook {
  private last: WorldMap | null = null
  private readonly wars = new Map<string, Seen>()

  /* A new map of the watched world (or the same one again), at a time in ms on the clock its changes run on (way/wayClock.ts). */
  feed(map: WorldMap, at: number): void {
    const prev = this.last
    if (prev === map) {
      return
    }
    this.last = map
    const fresh = prev === null || prev.rec !== map.rec || prev.land !== map.land
    if (fresh) {
      this.wars.clear()
    }
    const live = new Set<string>()
    for (const w of map.warList) {
      const key = keyOf(w.a, w.b, w.start)
      live.add(key)
      const region = warPlace(map, w)
      const seen = this.wars.get(key)
      const next = { sides: warSides(w), region, cell: battleCell(map, w, region), fought: foughtRegion(map, w) >= 0 }
      if (seen === undefined) {
        this.wars.set(key, { a: w.a, b: w.b, start: w.start, ...next, firstAt: at, endAt: -1 })
      } else if (next.region >= 0) {
        Object.assign(seen, next)
      }
    }
    for (const [key, seen] of this.wars) {
      if (!live.has(key) && seen.endAt < 0) {
        seen.endAt = Math.max(at, seen.firstAt + MIN_SHOWN_MS)
      }
    }
  }

  /* What to draw at a time on that clock. */
  lookAt(at: number): WarLook {
    for (const [key, seen] of this.wars) {
      if (seen.endAt >= 0 && at - seen.endAt >= FADE_MS) {
        this.wars.delete(key)
      }
    }
    if (this.wars.size === 0) {
      return NO_WAR
    }
    const order = [...this.wars.values()].filter((s) => s.region >= 0).sort((x, y) => (x.endAt < 0 ? 0 : 1) - (y.endAt < 0 ? 0 : 1) || y.start - x.start || x.a - y.a)
    let moving = false
    const marks: WarMark[] = order.map((s, rank) => {
      const fading = s.endAt >= 0 && at >= s.endAt
      moving ||= fading
      const alpha = fading ? Math.max(0, 1 - (at - s.endAt) / FADE_MS) : 1
      return { a: s.a, b: s.b, sides: s.sides, region: s.region, cell: s.cell, fought: s.fought, rank: Math.min(rank, BRIGHT_WARS), alpha }
    })
    let key = marks.length * 7
    for (const m of marks) {
      key = (key * 31 + m.region * 4 + m.rank) % 1048573
    }
    if (moving) {
      key = (key * 31 + Math.floor((at / 1000) * STEP_HZ)) % 1048573
    }
    return { marks, key: key + 1 }
  }
}
