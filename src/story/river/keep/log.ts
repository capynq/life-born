import type { GroundKey } from '../../hands/finds'
import type { Cell } from '../../land/here'
import type { Rooted } from '../../village/village'
import { KEEP } from '../river.constants'
import type { Course } from './course'

/* A world of a star, whichever of its grounds. */
export type World = Pick<GroundKey, 'sysId' | 'slot' | 'moon'>

/* One river: its number, the year it began, and its way as far as it is written down. */
export interface Run {
  id: number
  year: number
  course: Course
}

/* All water he set free on one ground: the river of its lake, the arms of that and what he melted there; and the villages as they last stood by it. */
export interface Watered {
  ground: GroundKey
  runs: Run[]
  homes?: readonly Rooted[]
}

/* A tenth of a cell is as near as a house is put back. */
const near = (at: Cell): Cell => ({ col: Math.round(at.col * 10) / 10, row: Math.round(at.row * 10) / 10 })
const short = (k: Rooted): Rooted => ({ ...k, hearth: near(k.hearth), stands: k.stands?.map((c) => c && near(c)), plots: k.plots?.map((p) => ({ ...p, ...near(p) })) })

/* A lake that ran out long ago and of which no more is kept. */
const EMPTY: Course = { legs: [], pools: [], pond: 0, flood: 0, lake: true }

const isOn = (a: World, b: World): boolean => a.sysId === b.sysId && a.slot === b.slot && a.moon === b.moon
const hasLake = ({ runs }: Watered): boolean => runs.some((k) => k.course.lake)
const isBare = ({ runs }: Watered): boolean => runs.every((k) => k.course.legs.length === 0)
const copyOf = (k: Watered): Watered => ({ ...k, ground: { ...k.ground }, runs: k.runs.map((r) => ({ ...r })) })

/* The rivers since the story began, a place for each ground. So many are kept on a world, the oldest let go first; but a lake that ran out never comes back. */
export class RiverLog {
  private rows: Watered[] = []
  private last = 0

  /* It is told as it is kept: what is written to it later stays. */
  add({ sysId, slot, moon, spot }: GroundKey, year: number, course: Course): Run {
    const row = this.at({ sysId, slot, moon, spot }) ?? { ground: { sysId, slot, moon, spot }, runs: [] }
    const run = { id: ++this.last, year, course }
    this.rows = [...this.rows.filter((k) => k !== row), row]
    row.runs.push(run)
    if (row.runs.length > KEEP.runs) {
      row.runs.splice(row.runs.findIndex((k) => !k.course.lake), 1)
    }
    this.fit(row.ground)
    return run
  }

  private fit(world: World): void {
    const rows = this.on(world)
    const lakes = rows.filter((k) => hasLake(k) && !isBare(k))
    const others = rows.filter((k) => !hasLake(k))
    if (others.length > KEEP.grounds) {
      this.rows.splice(this.rows.indexOf(others[0]), 1)
    }
    if (lakes.length > KEEP.lakes) {
      const [oldest] = lakes
      oldest.runs = oldest.runs.filter((k) => k.course.lake).map((k) => ({ ...k, course: EMPTY }))
      delete oldest.homes
    }
  }

  private at(ground: GroundKey): Watered | undefined {
    return this.rows.find((k) => k.ground.spot === ground.spot && isOn(k.ground, ground))
  }

  /* The villages by the water of a ground, as they stand now. */
  settle(ground: GroundKey, homes: readonly Rooted[]): void {
    const row = this.at(ground)
    if (row !== undefined && homes.length > 0) {
      row.homes = homes.map(short)
    }
  }

  on(world: World): readonly Watered[] {
    return this.rows.filter((k) => isOn(k.ground, world))
  }

  /* Undefined while no water was set free. */
  get state(): Watered[] | undefined {
    return this.rows.length === 0 ? undefined : this.rows.map(copyOf)
  }

  restore(kept: readonly Watered[] | undefined): void {
    this.rows = (kept ?? []).map(copyOf)
    this.last = this.rows.reduce((n, k) => k.runs.reduce((m, r) => Math.max(m, r.id), n), 0)
  }
}
