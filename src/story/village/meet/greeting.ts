import type { Cell, Here } from '../../land/here'
import { FORE, WET } from '../../land/ground/ground.constants'
import { inHomes } from '../homes'
import { apart, offBy } from '../lay/lie'
import type { Hamlet } from '../village'
import { PACE } from '../folk/folk.constants'
import type { Person } from '../folk/person'
import type { Manner } from './manner'
import { GREET, WARMTH, YIELD } from './meet.constants'

interface Seat {
  at: Cell
  left: number
  /* Where he stood when the place was chosen. */
  him: Cell
}

/* What one of them does about the stranger. */
export type Answer = { to: Cell; pace: number } | 'look' | null

/* A village and a stranger on foot: some go to meet him, others keep the way between them, and the shy children run home. */
export class Greeting {
  private readonly seats = new Map<Person, Seat>()
  private readonly rests = new Map<Person, number>()
  private readonly late = new Map<Person, number>()
  private due = 0
  /* Those with a craft: nobody stands in their light. */
  private busy: readonly Person[] = []

  constructor(private readonly place: { readonly hamlet: Hamlet }, private readonly here: Here) {}

  leave(): void {
    this.seats.clear()
    this.late.clear()
  }

  /* Once a step, for the whole village. */
  step(dt: number, folk: readonly Person[], him: Cell | null, { greets, near, warmth }: Manner): void {
    this.busy = folk.filter((k) => k.role !== null && !k.hidden)
    for (const [who, left] of this.rests) {
      if (left > dt) {
        this.rests.set(who, left - dt)
      } else {
        this.rests.delete(who)
      }
    }
    if (him === null || apart(him, this.place.hamlet.hearth) > GREET.home) {
      this.leave()
      return
    }
    for (const [who, seat] of this.seats) {
      seat.left -= dt
      if (seat.left <= 0 || who.called || who.hidden) {
        this.seats.delete(who)
        this.rests.set(who, who.draws.within(GREET.again))
      } else if (apart(seat.him, him) > GREET.moved) {
        seat.him = { col: him.col, row: him.row }
        seat.at = this.seatOf(who, him, near)
      }
    }
    this.due -= dt
    if (this.due <= 0) {
      this.due = GREET.gone / 6
      this.call(folk, him, { greets, near, warmth })
    }
  }

  /* The nearest who are free go, one at a time; of a warm people its children too. */
  private call(folk: readonly Person[], him: Cell, { greets, near, warmth }: Manner): void {
    const grown = [...this.seats.keys()].filter((k) => !k.looks.child).length
    const free = folk.filter((k) => !k.hidden && !k.called && !this.seats.has(k) && !this.rests.has(k) && apart(k, him) < GREET.sees && (k.looks.child ? warmth > WARMTH.open : grown < greets))
    const next = free.sort((a, b) => apart(a, him) - apart(b, him)).at(0)
    if (next !== undefined) {
      this.seats.set(next, { at: this.seatOf(next, him, next.looks.child ? near * 0.8 : near), left: next.draws.within(GREET.lasts), him: { col: him.col, row: him.row } })
    }
  }

  /* Before him, on the side of their fire, each a little beside the other. */
  private seatOf(who: Person, him: Cell, near: number): Cell {
    const { hearth } = this.place.hamlet
    const taken = [...this.seats].filter(([k]) => k !== who).map(([, s]) => s.at)
    const base = Math.atan2((hearth.row - him.row) / FORE, hearth.col - him.col)
    let best: Cell = who
    let least = Infinity
    for (let k = -GREET.ways; k <= GREET.ways; k++) {
      const a = base + k * GREET.fan * 0.5 + (who.draws.next() - 0.5) * 0.25
      const d = near + 3 + who.draws.next() * GREET.deep
      const at = offBy(him, Math.cos(a) * d, Math.sin(a) * d)
      const bad = this.here.at(at.col, at.row) < 0 || this.here.wet(at.col, at.row) > WET.land || inHomes([this.place.hamlet], at) || taken.some((q) => apart(q, at) < GREET.apart) || this.busy.some((q) => apart(q, at) < GREET.busy)
      const way = apart(who, at) + Math.abs(k) * 5
      if (!bad && way < least) {
        least = way
        best = at
      }
    }
    return { col: best.col, row: best.row }
  }

  /* Whether he takes this one's mind off his day, and what comes of it. */
  answer(dt: number, who: Person, him: Cell, { near, warmth }: Manner): Answer {
    const far = apart(who, him)
    const child = who.looks.child
    if (child && warmth < WARMTH.shy && far < near * YIELD.home) {
      hide(who)
      return null
    }
    if (far < near * YIELD.from && !who.hidden) {
      const k = (near * YIELD.to) / Math.max(1, far)
      return { to: this.dry(who, him, k), pace: far < near * YIELD.haste ? PACE.haste : child ? PACE.run : PACE.walk }
    }
    const seat = this.seats.get(who)
    if (seat === undefined) {
      return this.glances(dt, who, far, warmth) ? 'look' : null
    }
    const wait = Math.max(0, (this.late.get(who) ?? who.draws.within(GREET.late)) - dt)
    this.late.set(who, wait)
    return wait > 0 || apart(who, seat.at) < 3 ? 'look' : { to: seat.at, pace: child ? PACE.run : PACE.walk * (0.8 + warmth * 0.3) }
  }

  /* The first time each of them sees him he looks up, one after the other. */
  private glances(dt: number, who: Person, far: number, warmth: number): boolean {
    if (far > GREET.glance || who.hidden) {
      return false
    }
    const seen = this.late.get(who) ?? who.draws.within(GREET.late) + far / 90
    const on = seen - dt
    this.late.set(who, on)
    return on < 0 && on > -2 - (who.id % 5) * (1.6 - warmth)
  }

  /* Straight away from him, or toward the fire where that way is water or a wall. */
  private dry(who: Person, him: Cell, k: number): Cell {
    const { hearth } = this.place.hamlet
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const x = (who.col - him.col) * k + 0.5
      const y = ((who.row - him.row) / FORE) * k + 0.5
      const at = offBy(him, x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn))
      if (this.here.wet(at.col, at.row) === WET.land && !inHomes([this.place.hamlet], at) && this.here.at(at.col, at.row) >= 0) {
        return at
      }
    }
    return hearth
  }
}

/* Home as fast as he can, and in there for a while. */
function hide(who: Person): void {
  const { door, out } = who.home.hut
  if (!who.hidden && who.todo.every((k) => k.does !== 'inside')) {
    who.set([{ at: out, does: 'stand', lasts: 0, run: true }, { at: door, does: 'inside', lasts: who.draws.within(YIELD.child), run: true }])
  }
}
