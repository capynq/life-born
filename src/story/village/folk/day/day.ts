import { FORE } from '../../../land/ground/ground.constants'
import type { Cell, Here } from '../../../land/here'
import { apart } from '../../lay/lie'
import type { Comer } from '../../meet/giving'
import { GIFT, WARMTH } from '../../meet/meet.constants'
import { errand } from '../errands'
import { ABOUT, HEED, PACE, ROOM } from '../folk.constants'
import type { Person } from '../person'
import type { Place } from '../place'

/* Who has come, and whether she is in the air. */
export interface Guests extends Comer {
  aloft: boolean
}

/* What takes his mind off all else and leads him, true while it does. */
export type Minds = ((dt: number, who: Person) => boolean) | null

/* The day of each of them: on with what he set out to do, till something takes his mind off it. */
export class Day {
  constructor(private readonly here: Here) {}

  /* `offered`: something is held out to him. */
  step(dt: number, who: Person, place: Place, guests: Guests, offered: boolean, minds: Minds): void {
    if (!this.heeds(dt, who, place, guests, offered, minds)) {
      this.live(dt, who, place, guests)
    }
  }

  /* Whether she or he takes his mind off what he is at: he stands and looks, or comes nearer. */
  private heeds(dt: number, who: Person, place: Place, { ship, aloft, pilot }: Guests, offered: boolean, minds: Minds): boolean {
    const { draws, looks } = who
    const off = apart(who, ship)
    if (aloft && off < ROOM.under) {
      this.flee(dt, who, ship)
      return true
    }
    if (minds?.(dt, who) === true) {
      return true
    }
    /* Knocked over he lies there, then goes on where he was. */
    if (who.fallen > 0) {
      who.halt(dt)
      who.waves = false
      return true
    }
    if (who.refuses > 0 && pilot !== null) {
      who.refuses -= dt
      watch(dt, who, pilot)
      who.waves = false
      return true
    }
    if (who.called) {
      return false
    }
    if (offered && pilot !== null) {
      watch(dt, who, pilot)
      who.waves = false
      return true
    }
    if (aloft && off < HEED.ship) {
      who.late = who.late < 0 ? draws.within(HEED.late) : Math.max(0, who.late - dt)
      if (who.late === 0) {
        who.heed = Math.max(who.heed, draws.within(HEED.ship_s))
      }
    } else {
      who.late = -1
    }
    /* One with a craft goes on with it while the others gather. */
    if (pilot !== null && !aloft && who.role === null && this.meets(dt, who, place, pilot, ship)) {
      return true
    }
    who.waves = false
    if (who.heed <= 0) {
      return false
    }
    who.heed -= dt
    if (who.hidden) {
      return false
    }
    const near = looks.child ? HEED.child : HEED.grown
    const comes = looks.child ? off < HEED.far + near : (who.id * 37) % 100 < HEED.nearer * 100
    if (comes && off > near + 4) {
      const k = near / off
      who.does = 'stand'
      who.go(dt, { col: ship.col + (who.col - ship.col) * k, row: ship.row + (who.row - ship.row) * k }, looks.child ? PACE.run : PACE.walk, this.here, ship)
      return true
    }
    watch(dt, who, ship)
    return true
  }

  /* The stranger is out of his ship: whether this one goes to him, makes way for him or only looks. */
  private meets(dt: number, who: Person, { greeting, manner }: Place, pilot: Cell, ship: Cell): boolean {
    const answer = greeting.answer(dt, who, pilot, manner)
    if (answer === null) {
      return false
    }
    who.waves = false
    if (answer === 'look' || who.go(dt, answer.to, answer.pace, this.here, ship)) {
      watch(dt, who, pilot)
      who.waves = who.waves && manner.warmth > WARMTH.open
    } else {
      who.does = 'stand'
      who.load = who.load === 'hoe' && !who.bright ? null : who.load
    }
    return true
  }

  private flee(dt: number, who: Person, ship: Cell): void {
    const d = apart(who, ship) || 1
    const k = (ROOM.under + ABOUT.flees) / d
    who.does = 'stand'
    who.hidden = false
    who.go(dt, { col: ship.col + (who.col - ship.col) * k + 1, row: ship.row + (who.row - ship.row) * k + FORE }, PACE.haste, this.here, ship)
  }

  /* On with what he has set out to do. */
  private live(dt: number, who: Person, place: Place, { ship, aloft }: Guests): void {
    const { stop } = who
    if (stop === undefined) {
      who.todo = place.crafts.todo(who) ?? errand(who, place)
      who.halt(dt)
      return
    }
    if (who.does === 'stand' || who.since === 0) {
      const top = stop.run === true ? PACE.run : who.called ? GIFT.pace : who.load === 'jar' || who.load === 'wood' ? PACE.laden : PACE.walk * (0.86 + (who.id % 5) * 0.07)
      if (apart(who, stop.at) > 2.4 && !who.go(dt, stop.at, top, this.here, ship)) {
        who.does = 'stand'
        who.since = 0
        who.load = stop.does === 'hoe' || stop.does === 'chop' ? 'hoe' : stop.does === 'draw' ? (stop.takes ?? who.load) : who.load
        return
      }
    }
    who.halt(dt)
    if (who.since === 0) {
      stop.begins?.()
    }
    who.does = stop.does
    who.hidden = stop.does === 'inside'
    who.since += dt
    if (stop.to !== undefined) {
      who.lookAt(stop.to)
      who.face = SIDEWAYS.has(stop.does) ? 'side' : who.face
    }
    if (who.since >= stop.lasts || (who.hidden && aloft && who.since > ABOUT.hears)) {
      this.next(who)
    }
  }

  private next(who: Person): void {
    const done = who.todo.shift()
    const { stop } = who
    who.hidden = false
    who.since = 0
    who.does = 'stand'
    done?.then?.()
    who.load = who.role !== null && who.load === 'hoe' ? null : done?.does === 'lay' ? null : stop?.does === 'lay' ? (stop.takes ?? null) : who.load === 'hoe' && stop?.does !== 'hoe' && done?.does !== 'hoe' ? null : who.load
  }
}

/* What one does turned to the side. */
const SIDEWAYS = new Set<Person['does']>(['hoe', 'chop', 'strike', 'pour', 'plant'])

/* He stands, or stays on his log, and looks there; some raise a hand. */
function watch(dt: number, who: Person, at: Cell): void {
  who.halt(dt)
  who.does = who.does === 'sit' ? 'sit' : 'stand'
  who.lookAt(at)
  who.waves = (who.id * 53) % 100 < HEED.waves * 100
}
