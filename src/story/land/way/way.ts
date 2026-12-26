import { apart } from '../../village/lay/lie'
import type { Blocked } from '../footing'
import type { Cell } from '../here'
import type { Floor } from './floor'
import { Search } from './search'
import { AGAIN, ASIDE, TURN, WORK } from './way.constants'

/* Whoever walks to a goal: he heads for `via` first. */
export interface Walker extends Cell {
  goal: Cell | null
  via: Cell | null
}

/* The way one of them goes round water, rocks and walls. It is looked for once, when he gets a goal the straight line does not lead to; where there is none he goes as near as he can. */
export class Way {
  private readonly search: Search
  /* The place he was sent to, and where he will stand in the end. */
  private asked: Cell | null = null
  private end: Cell | null = null
  private barred = false
  /* The way found, and the corner of it he heads for. */
  private spots: Cell[] = []
  private sums: number[] = []
  private corner = 0
  private looks: 'no' | 'floor' | 'search' = 'no'
  private from = -1
  private found: Cell = { col: 0, row: 0 }
  private rest = 0
  private least = Infinity
  private idle = 0
  private tries = 0
  /* The way must come so near; one who is led goes as near as he can. */
  private within = Infinity

  constructor(private readonly floor: Floor) {
    this.search = new Search(floor)
  }

  /* One step of time before he walks: sets where he heads. True in the moment he stands as near as he gets to a place he cannot reach. */
  lead(dt: number, who: Walker, blocked: Blocked): boolean {
    const { goal } = who
    if (this.floor.renew(blocked) && this.asked !== null) {
      this.again(who, this.asked)
    }
    this.rest = Math.max(0, this.rest - dt)
    if (goal === null) {
      const stands = this.barred && this.looks === 'no' && this.end !== null && apart(who, this.end) < TURN.near
      this.drop()
      who.via = null
      this.ahead(who)
      return stands
    }
    if (!this.knows(goal)) {
      this.ask(who, goal)
    }
    this.think(who)
    this.head(dt, who, goal)
    return false
  }

  /* Looks for the way from one place to within `near` of another, for someone it does not lead. */
  scout(from: Cell, to: Cell, near: number): void {
    this.drop()
    this.within = near
    this.ask({ ...from, goal: to, via: null }, to)
  }

  /* The corners of that way, the last where it ends, or none if there is no way; null while it is still looked for. He who walks there gets to know the ground, it only waits for that. */
  corners(from: Cell): readonly Cell[] | null {
    if (this.looks !== 'no') {
      this.think(from, 0, WORK.scout)
      return null
    }
    const { spots, corner } = this
    const out = spots.slice(corner, corner + 1)
    for (let k = corner; k < spots.length - 1; ) {
      k = this.pull(spots[k], k)
      out.push(spots[k])
    }
    return out
  }

  private drop(): void {
    this.asked = null
    this.end = null
    this.barred = false
    this.spots = []
    this.looks = 'no'
    this.tries = 0
  }

  /* While he has no goal the ground about him is looked at, so that it is known when he gets one. */
  private ahead(who: Cell): void {
    const from = this.floor.near(who)
    if (from >= 0) {
      this.floor.spread(from, WORK.ground)
    }
  }

  private knows(goal: Cell): boolean {
    return goal === this.end || (this.asked !== null && apart(goal, this.asked) < 0.01)
  }

  /* A new place while he still looks for a way, or has just found one, waits its turn: one who is led would else begin anew for ever. */
  private ask(who: Walker, goal: Cell): void {
    const { floor } = this
    const to = floor.meant(goal, who)
    if (floor.line(who, to) < Infinity) {
      this.asked = { ...goal }
      this.straight(to)
      return
    }
    if (this.looks !== 'no' || (this.end !== null && this.rest > 0)) {
      return
    }
    this.tries = 0
    this.again(who, goal)
  }

  private straight(to: Cell): void {
    this.looks = 'no'
    this.barred = false
    this.end = { ...to }
    this.spots = [this.end]
    this.sums = [0]
    this.aim(0)
  }

  /* Looks for a way from where he is. */
  private again(who: Cell, goal: Cell): void {
    this.asked = { ...goal }
    this.rest = AGAIN.led
    this.looks = 'floor'
    this.from = this.floor.near(who)
    if (this.from < 0) {
      this.straight(this.floor.meant(goal, who))
    }
  }

  private aim(corner: number): void {
    this.corner = corner
    this.least = Infinity
    this.idle = 0
  }

  /* A frame's share of the looking. */
  private think(who: Cell, ground: number = WORK.ground, squares: number = WORK.search): void {
    if (this.looks === 'floor' && this.floor.spread(this.from, ground)) {
      const to = this.choose(who)
      if (to < 0) {
        this.drop()
        return
      }
      this.search.begin(this.from, to)
      this.looks = 'search'
    }
    if (this.looks === 'search' && this.search.work(squares)) {
      const { spots, sums } = this.search.way()
      const last = spots[spots.length - 1]
      this.end = this.floor.toward(last, this.found)
      this.spots = [...spots, this.end]
      this.sums = [...sums, sums[sums.length - 1] + apart(last, this.end)]
      this.looks = 'no'
      this.aim(this.pull(who, 0))
    }
  }

  /* The square to look for a way to: the one he was sent to, or the nearest to it that can be reached; -1 for none. */
  private choose(who: Cell): number {
    const { floor, from } = this
    const asked = this.asked ?? who
    const part = floor.part[from]
    const to = floor.meant(asked, who)
    this.found = to
    const o = floor.near(to, part)
    if (o >= 0 && floor.part[o] === part) {
      this.barred = false
      return o
    }
    const near = floor.nearest(part, this.within < Infinity ? asked : to, who, this.within)
    this.barred = floor.free(asked.col, asked.row) && apart(floor.spot(near), to) > ASIDE.far
    return near
  }

  /* The furthest corner after the k-th he can walk to straight, if that takes no longer. */
  private pull(who: Cell, k: number): number {
    const { spots, sums, floor } = this
    const last = spots.length - 1
    const good = (n: number): boolean => floor.line(who, spots[n], n === last ? 0 : TURN.wide) <= (sums[n] - sums[k]) * TURN.dearer + TURN.more
    let on = Math.min(k + 1, last)
    let step = 1
    while (on < last && good(Math.min(on + step, last))) {
      on = Math.min(on + step, last)
      step *= 2
    }
    for (; step >= 1; step = Math.floor(step / 2)) {
      if (on + step <= last && good(on + step)) {
        on += step
      }
    }
    return on
  }

  private head(dt: number, who: Walker, goal: Cell): void {
    if (this.end === null) {
      who.via = { col: who.col, row: who.row }
      return
    }
    const at = this.spots[this.corner]
    const far = apart(who, at)
    if (at !== this.end && far < TURN.near) {
      const next = this.pull(who, this.corner)
      if (far < 1 || this.floor.line(who, this.spots[next]) < Infinity) {
        this.aim(next)
      }
    }
    if (this.knows(goal)) {
      who.goal = this.end
    }
    const waits = who.goal !== this.end && this.corner === this.spots.length - 1 && far < TURN.near
    who.via = waits ? { col: who.col, row: who.row } : this.spots[this.corner]
    this.watch(dt, who)
  }

  /* He does not come nearer: he looks for a way from where he is, and after a few times he leaves it. */
  private watch(dt: number, who: Walker): void {
    const far = apart(who, this.spots[this.corner])
    if (far < this.least - 0.5) {
      this.least = far
      this.idle = 0
      return
    }
    this.idle += dt
    if (this.idle < AGAIN.after || this.looks !== 'no' || this.asked === null) {
      return
    }
    if (++this.tries > AGAIN.tries) {
      who.goal = null
      return
    }
    this.idle = 0
    this.again(who, this.asked)
  }
}
