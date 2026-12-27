import { clamp } from '../base/math'
import type { Afoot } from '../land/afoot'
import type { Cell } from '../land/here'
import { LADDER } from '../land/land.constants'
import { TURN } from '../land/way/way.constants'
import { Way } from '../land/way/way'
import { apart } from '../village/lay/lie'
import type { Act, Toward } from './cue'
import { GROUND_CUE, LEGS } from './hints.constants'
import { bend, freeFor, left, legsOf, type Clear, type Leg } from './legs'

/* The way to what one hint is about; without legs there is none, or it is not found yet. */
interface Course {
  /* Where that is now, and where it was when the way was found. */
  to: Cell
  end: Cell
  /* So near to it the way must come. */
  near: number
  clear: Clear
  legs: readonly Leg[]
  /* It was looked for, and no way leads there. */
  cut: boolean
  /* Seconds since it was looked at. */
  since: number
  /* Seconds since a hint asked for it: there may be many steps between two pictures. */
  idle: number
}

/* Which key leads him to a thing, by the way a click on the ground would take him. A key stays lit until its stretch is walked, or he has left it. */
export class Guide {
  private readonly way: Way
  private readonly courses = new Map<Act, Course>()
  /* The one a way is looked for now, and from where. */
  private sought: { course: Course; from: Cell } | null = null
  private turns: number

  constructor(private readonly afoot: Afoot) {
    this.way = new Way(afoot.floor)
    this.turns = afoot.floor.turns
  }

  /* The key to press now; null where no way leads there, or while it is looked for. */
  toward(act: Act, { col, row }: Cell, near: number): Toward | null {
    const to = { col, row }
    let course = this.courses.get(act)
    if (course === undefined || apart(course.to, to) > LEGS.other) {
      course = { to, end: to, near, clear: this.clearFor(act), legs: [], cut: false, since: 0, idle: 0 }
      this.courses.set(act, course)
      this.look(course)
    }
    Object.assign(course, { to, near, idle: 0 })
    return course.legs.at(0)?.key ?? null
  }

  /* Where that hint is about lies cut off from him, as far as one knows. */
  cut(act: Act): boolean {
    return this.courses.get(act)?.cut === true
  }

  /* One way is looked for at a time, a little in each frame. */
  step(dt: number): void {
    const { afoot: { floor, pilot }, courses } = this
    if (floor.turns !== this.turns) {
      this.turns = floor.turns
      courses.clear()
    }
    for (const [act, course] of courses) {
      course.since += dt
      course.idle += dt
      course.legs = walked(course.legs, pilot)
      if (course.idle > GROUND_CUE.looks) {
        courses.delete(act)
      }
    }
    const all = [...courses.values()]
    if (this.sought !== null && all.includes(this.sought.course)) {
      this.seek(this.sought.course, this.sought.from)
      return
    }
    this.sought = null
    const due = all.find((k) => k.since >= GROUND_CUE.looks)
    if (due !== undefined) {
      due.since = 0
      if (!this.holds(due)) {
        this.look(due)
      }
    }
  }

  /* Who goes up at the foot of her ladder is aboard: only what is meant for her leads there. */
  private clearFor(act: Act): Clear {
    const { afoot, afoot: { floor } } = this
    const climbs = act === 'aboard' || act === 'stow'
    const past = (at: Cell, { key, end }: Leg): boolean => key === 'w' && apart(afoot.door, { col: at.col, row: clamp(afoot.door.row, end.row, at.row) }) < LADDER.draws + TURN.near
    return (at, leg, wide) => (climbs || !past(at, leg)) && floor.line(at, leg.end, wide) < Infinity
  }

  /* The way found before still leads there, he is on it, and its key does not run him into an edge. */
  private holds({ legs, to, end, clear }: Course): boolean {
    const { pilot } = this.afoot
    const leg = legs.at(0)
    if (leg === undefined || apart(to, end) > LEGS.level) {
      return false
    }
    const { along, beside } = left(leg, pilot)
    return along > TURN.near && beside < LEGS.strays && clear(pilot, leg, 0) && freeFor(clear, leg, pilot, 1) > 0
  }

  /* With one turn, if that will do; else a way round is looked for. */
  private look(course: Course): void {
    const { pilot } = this.afoot
    const from = { col: pilot.col, row: pilot.row }
    const { to, legs, clear } = course
    course.end = to
    const plain = bend(clear, from, to, legs.at(0)?.key ?? null)
    if (plain !== null) {
      course.legs = plain
      course.cut = false
    } else if (this.sought === null) {
      this.way.scout(from, to, course.near)
      this.sought = { course, from }
    } else {
      course.since = GROUND_CUE.looks
    }
  }

  private seek(course: Course, from: Cell): void {
    const corners = this.way.corners(from)
    if (corners === null) {
      return
    }
    this.sought = null
    course.since = 0
    const { floor } = this.afoot
    const end = corners.at(-1)
    const leads = end !== undefined && apart(end, course.end) <= course.near && (corners.length > 1 || floor.line(from, end) < Infinity)
    course.legs = leads ? legsOf(course.clear, from, corners, course.legs.at(0)?.key ?? null) : []
    course.cut = !leads
  }
}

/* Without the legs he has behind him; the last stays until there is another. */
function walked(legs: readonly Leg[], at: Cell): readonly Leg[] {
  const on = legs.findIndex((k) => left(k, at).along > TURN.near)
  return on === 0 ? legs : legs.slice(on)
}
