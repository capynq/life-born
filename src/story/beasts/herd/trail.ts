import type { Cell, Here } from '../../land/here'
import { WET } from '../../land/ground/ground.constants'
import { Floor } from '../../land/way/floor'
import { Way } from '../../land/way/way'
import { apart } from '../../village/lay/lie'
import type { Beast } from './beast'
import { stands, type Land } from './footing'
import { FOOTING, TRAIL } from './herd.constants'

/* A way over the ground, corner by corner; null while it is still looked for. */
export interface Trail {
  readonly from: Cell
  readonly to: Cell
  corners: readonly Cell[] | null
}

/* The ways of the beasts of a ground, where no straight line leads: looked for one after the other, a little in each frame. */
export class Trails {
  private readonly floor: Floor
  private readonly way: Way
  private readonly asked: Trail[] = []
  private begun = false
  private land: Land
  /* Where his ship stood when the floor was looked at. */
  private stood = ''

  constructor(here: Here) {
    this.floor = new Floor(here, { wet: WET.knee, step: FOOTING.step })
    this.way = new Way(this.floor)
    this.land = { here, ship: null, wreck: null }
  }

  clear(): void {
    this.asked.length = 0
    this.begun = false
    this.floor.forget()
  }

  step(land: Land): void {
    this.land = land
    const { ship, wreck } = land
    const stood = `${ship?.col} ${ship?.row} ${wreck?.col} ${wreck?.row}`
    if (stood !== this.stood) {
      this.stood = stood
      this.floor.forget()
    }
    if (this.floor.renew((col, row) => !stands(this.land, { col, row }))) {
      this.begun = false
    }
    const [now] = this.asked
    if (now === undefined) {
      return
    }
    if (!this.begun) {
      this.begun = true
      this.way.scout(now.from, now.to, Infinity)
    }
    const from = this.floor.near(now.from)
    if (from >= 0) {
      this.floor.spread(from, TRAIL.ground)
    }
    const corners = this.way.corners(now.from)
    if (corners !== null) {
      now.corners = corners
      this.asked.shift()
      this.begun = false
    }
  }

  /* Whether it can walk from one place straight to the other. */
  straight(a: Cell, b: Cell): boolean {
    return this.floor.line(a, b) < Infinity
  }

  /* `from` stays where it is till the way is found. */
  ask(from: Cell, to: Cell): Trail {
    const out: Trail = { from: { col: from.col, row: from.row }, to, corners: null }
    this.asked.push(out)
    return out
  }

  /* The ground is another, and those who look for these ways are still there. */
  carry(those: ReadonlySet<Trail>): void {
    this.asked.splice(0, Infinity, ...this.asked.filter((k) => those.has(k)))
    this.begun = false
    this.floor.forget()
  }

  /* It goes no more. */
  drops(trail: Trail | null): void {
    const k = trail === null ? -1 : this.asked.indexOf(trail)
    if (k > 0) {
      this.asked.splice(k, 1)
    }
  }

  /* What is left of a way for one who stands elsewhere: from the last corner it can walk to straight; null where it can walk to none. */
  joins(who: Cell, { corners }: Trail, to: Cell): Trail | null {
    if (corners === null || corners.length === 0 || !this.straight(corners[corners.length - 1], to)) {
      return null
    }
    for (let k = corners.length - 1; k >= 0; k--) {
      if (this.straight(who, corners[k])) {
        return { from: who, to, corners: [...corners.slice(k), to] }
      }
    }
    return null
  }
}

/* All the places of a way. */
export const pathOf = (trail: Trail | null): Cell[] => (trail === null ? [] : [trail.from, trail.to, ...(trail.corners ?? [])])

/* Whether a way ends where it was meant to. */
export const leads = ({ corners, to }: Trail): boolean => corners !== null && corners.length > 0 && apart(corners[corners.length - 1], to) < TRAIL.meets

/* Where it goes now to get to its goal: the corner of its way it heads for. Null where it comes no nearer, however often it looks for a way. */
export function corner(who: Beast, goal: Cell, dt: number, trails: Trails): Cell | null {
  const { gets } = who
  const corners = who.trail?.corners ?? [goal]
  while (who.corner < corners.length - 1 && apart(who, corners[who.corner]) < TRAIL.near && trails.straight(who, corners[who.corner + 1])) {
    who.corner++
    gets.least = Infinity
  }
  const at = corners[who.corner]
  if (at === undefined || (who.corner === corners.length - 1 && apart(who, at) < 2.5)) {
    return null
  }
  const far = apart(who, at)
  gets.idle = far < gets.least - 1 ? 0 : gets.idle + dt
  gets.least = Math.min(gets.least, far)
  if (gets.idle > TRAIL.after) {
    if (++gets.tries > TRAIL.tries) {
      return null
    }
    who.sets(goal, trails.ask(who, goal))
  }
  return at
}
