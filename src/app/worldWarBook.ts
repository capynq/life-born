import { NONE } from '../systems/world/config'
import type { WorldMap } from '../render/worldMap'
import { siteOf } from '../render/worldSite'
import { BRIGHT_WARS, FADE_MS, FLASH_HALF_MS, FLASH_MS, MIN_SHOWN_MS, STEP_HZ, SWEEP_MAX, SWEEP_MS } from '../render/worldWar.constants'
import { foughtRegion, NO_WAR, sweepOf, sweptOwners, warPlace, warSides, type WarFlash, type WarLook, type WarMark, type WarSweep } from '../render/worldWar'

/* The watched home world's wars as the page saw them (LB-133): fed each map the page builds from the sim's detail, it keeps when each war was first seen and when its row went, and diffs the owners of two maps in a row to find the regions a war took (owner changed and takenAt moved), each swept in from its border with a blink on a town there. A first map, another people or a new land starts over with nothing animated. Only marks are made here; the map is never written. */
interface Seen {
  a: number
  b: number
  start: number
  sides: [number, number]
  region: number
  cell: number
  fought: boolean
  taken: number
  holder: number
  loser: number
  firstAt: number
  endAt: number
}

interface Took {
  sweep: WarSweep
  at: number
}

interface Blink {
  cell: number
  razed: boolean
  at: number
}

const keyOf = (a: number, b: number, start: number): string => `${a}:${b}:${start}`

export class WorldWarBook {
  private last: WorldMap | null = null
  private readonly wars = new Map<string, Seen>()
  private took: Took[] = []
  private blinks: Blink[] = []
  private scratch = new Uint8Array(0)

  /* A new map of the watched world (or the same one again). */
  feed(map: WorldMap, wall: number): void {
    const prev = this.last
    if (prev === map) {
      return
    }
    this.last = map
    const fresh = prev === null || prev.rec !== map.rec || prev.land !== map.land
    if (fresh) {
      this.wars.clear()
      this.took = []
      this.blinks = []
    } else {
      this.diff(prev, map, wall)
    }
    const live = new Set<string>()
    for (const w of map.warList) {
      const key = keyOf(w.a, w.b, w.start)
      live.add(key)
      const region = warPlace(map, w)
      const taken = w.push < map.owner.length ? w.push : -1
      const holder = taken >= 0 ? map.owner[taken] : NONE
      const seen = this.wars.get(key)
      const next = { sides: warSides(w), region, cell: region < 0 ? -1 : siteOf(map.land, region), fought: foughtRegion(map, w) >= 0, taken, holder, loser: taken >= 0 ? (holder === w.a ? w.b : w.a) : NONE }
      if (seen === undefined) {
        this.wars.set(key, { a: w.a, b: w.b, start: w.start, ...next, firstAt: wall, endAt: -1 })
      } else if (next.region >= 0) {
        Object.assign(seen, next)
      }
    }
    for (const [key, seen] of this.wars) {
      if (!live.has(key) && seen.endAt < 0) {
        seen.endAt = Math.max(wall, seen.firstAt + MIN_SHOWN_MS)
      }
    }
  }

  private diff(prev: WorldMap, map: WorldMap, wall: number): void {
    const changed: number[] = []
    for (const r of map.land.habList) {
      if (map.owner[r] !== prev.owner[r] && map.takenAt[r] !== prev.takenAt[r] && map.takenAt[r] >= 0 && map.owner[r] !== NONE && prev.owner[r] !== NONE) {
        changed.push(r)
      }
    }
    if (changed.length === 0 || changed.length > SWEEP_MAX) {
      return
    }
    for (const r of changed) {
      this.took.push({ sweep: sweepOf(map, r, prev.owner[r], map.owner[r]), at: wall })
      const town = prev.towns.find((t) => t.region === r && !t.ruin)
      if (town !== undefined) {
        const now = map.towns.find((t) => t.id === town.id)
        this.blinks.push({ cell: town.cell, razed: now === undefined || now.ruin, at: wall })
      }
    }
  }

  /* What to draw at a wall time (ms). */
  lookAt(wall: number): WarLook {
    this.took = this.took.filter((t) => wall - t.at < SWEEP_MS)
    this.blinks = this.blinks.filter((b) => wall - b.at < FLASH_MS)
    for (const [key, seen] of this.wars) {
      if (seen.endAt >= 0 && wall - seen.endAt >= FADE_MS) {
        this.wars.delete(key)
      }
    }
    if (this.wars.size === 0 && this.took.length === 0 && this.blinks.length === 0) {
      return NO_WAR
    }
    const order = [...this.wars.values()].filter((s) => s.region >= 0).sort((x, y) => (x.endAt < 0 ? 0 : 1) - (y.endAt < 0 ? 0 : 1) || y.start - x.start || x.a - y.a)
    let moving = this.took.length > 0 || this.blinks.length > 0
    const marks: WarMark[] = order.map((s, rank) => {
      const fading = s.endAt >= 0 && wall >= s.endAt
      moving ||= fading
      const alpha = fading ? Math.max(0, 1 - (wall - s.endAt) / FADE_MS) : 1
      return { a: s.a, b: s.b, sides: s.sides, region: s.region, cell: s.cell, fought: s.fought, taken: s.taken, holder: s.holder, loser: s.loser, rank: Math.min(rank, BRIGHT_WARS), alpha }
    })
    const sweeps = this.took.map((t) => ({ ...t.sweep, progress: Math.min(1, (wall - t.at) / SWEEP_MS) }))
    const flashes: WarFlash[] = this.blinks.map((b) => ({ cell: b.cell, razed: b.razed, on: Math.floor((wall - b.at) / FLASH_HALF_MS) % 2 === 0 }))
    let key = marks.length * 7 + sweeps.length * 131 + flashes.length * 977
    for (const m of marks) {
      key = (key * 31 + m.region * 4 + m.rank + (m.taken + 1) * 1024) % 1048573
    }
    if (moving) {
      key = (key * 31 + Math.floor((wall / 1000) * STEP_HZ)) % 1048573
    }
    return { marks, sweeps, flashes, key: key + 1 }
  }

  /* The owners the globe shows while a region sweeps in. */
  ownersOf(map: WorldMap, look: WarLook): Uint8Array | undefined {
    if (look.sweeps.length === 0) {
      return undefined
    }
    if (this.scratch.length !== map.ownerCell.length) {
      this.scratch = new Uint8Array(map.ownerCell.length)
    }
    return sweptOwners(map.ownerCell, look.sweeps, this.scratch)
  }
}
