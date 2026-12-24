import { cellHash } from '../../surface/lifePaint'
import type { WorldMap, WorldTown } from '../worldMap'
import { sizeClass } from '../worldRoads'
import { SCAR_FROM, TURN_SALT } from './way.constants'

interface Turning {
  shown: WorldTown | null
  next: WorldTown | null
  due: number
  burns: boolean
}

const looksOf = (t: WorldTown | null): string => (t === null ? '' : `${t.cell}|${t.ruin ? 'x' : `${sizeClass(t.size)}|${t.era}|${t.capital}`}`)

/* The towns of the views that mark them: each founded, grown, crowned or fallen at a turn of its own, a taken one as the new colour comes to it. One that falls in ravaged land burns until its turn. */
export class TownWay {
  private readonly towns = new Map<number, Turning>()
  moving = false

  get shown(): WorldTown[] {
    return [...this.towns.values()].flatMap((t) => t.shown ?? [])
  }

  get burning(): ReadonlySet<number> {
    return new Set([...this.towns.values()].flatMap((t) => (t.burns && t.shown !== null ? [t.shown.id] : [])))
  }

  settle(map: WorldMap): void {
    this.towns.clear()
    this.moving = false
    for (const t of map.towns) {
      this.towns.set(t.id, { shown: t, next: t, due: Infinity, burns: false })
    }
  }

  /* `cellDue`: when a cell gets its new colour, Infinity when it keeps the one it has. */
  feed(map: WorldMap, now: number, span: number, cellDue: (cell: number) => number): void {
    const known = new Map(map.towns.map((t) => [t.id, t]))
    const changed: Turning[] = []
    for (const id of new Set([...this.towns.keys(), ...known.keys()])) {
      const next = known.get(id) ?? null
      const town = this.towns.get(id) ?? { shown: null, next: null, due: Infinity, burns: false }
      const same = looksOf(town.next) === looksOf(next)
      town.next = next
      if (looksOf(town.shown) === looksOf(next)) {
        Object.assign(town, { shown: next, due: Infinity, burns: false })
      } else if (!same) {
        town.burns = next?.ruin === true && town.shown?.ruin === false && map.devast[next.region] > SCAR_FROM
        changed.push(town)
      }
      if (town.shown === null && next === null) {
        this.towns.delete(id)
      } else {
        this.towns.set(id, town)
      }
    }
    const cellOf = (t: Turning): number => (t.next ?? t.shown)?.cell ?? 0
    changed.sort((p, q) => cellHash(TURN_SALT, cellOf(p)) - cellHash(TURN_SALT, cellOf(q)) || cellOf(p) - cellOf(q))
    changed.forEach((t, i) => {
      const taken = cellDue(cellOf(t))
      t.due = Math.min(t.due, taken < Infinity ? taken : now + (span * (i + 0.5)) / changed.length)
    })
    this.moving ||= changed.length > 0
  }

  step(now: number): void {
    if (!this.moving) {
      return
    }
    this.moving = false
    for (const [id, t] of this.towns) {
      if (t.shown === t.next) {
        continue
      }
      if (t.due > now) {
        this.moving = true
      } else if (t.next === null) {
        this.towns.delete(id)
      } else {
        Object.assign(t, { shown: t.next, due: Infinity, burns: false })
      }
    }
  }
}
