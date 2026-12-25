import type { Screen } from '../../base/screen'
import { seenAt, type Met } from '../../hands/bench'
import { paintLoad } from '../../hands/things/load'
import type { Ground } from '../../land/ground/ground'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here, Standing } from '../../land/here'
import type { Tracks } from '../../land/view/tracks'
import { apart } from '../lay/lie'
import type { Hamlet, People } from '../village'
import type { Comer } from '../meet/giving'
import { mannerOf } from '../meet/manner'
import { noMemory, shelfOf, type Memory } from '../meet/memory'
import { GIFT, GREET, WARMTH, WHO } from '../meet/meet.constants'
import { errand } from './errands'
import { afloat } from './boats'
import { ABOUT, DAWN, FAR, HEED, NO, PACE, ROOM } from './folk.constants'
import { Figures } from './figures'
import type { Person } from './person'
import { keyOf, renew, settle, type Place } from './place'

/* Who has come, and whether she is in the air. */
export interface Guests extends Comer {
  aloft: boolean
}

/* The people of the villages on a ground, each about his own day. */
export class Folk {
  readonly places: Place[] = []
  private known: Ground | null = null
  /* Their nature: drive less caution. */
  private lean = 0
  /* What each village keeps of him, for as long as one is here. */
  private readonly memories = new Map<string, Memory>()

  private readonly figures: Figures

  constructor(private readonly here: Here, private readonly tracks: Tracks) {
    this.figures = new Figures(here)
  }

  get all(): Person[] {
    return this.places.flatMap((p) => p.folk)
  }

  /* On a ground she comes to all are settled. Where a village stood there before, about the same fire, they go on with what they are at. */
  arrive(g: Ground, people: People | null): void {
    if (g === this.known) {
      return
    }
    this.known = g
    const { here } = this
    const were = this.places.splice(0)
    if (people !== null) {
      this.lean = people.lean
      this.places.push(...g.hamlets.map((h) => {
        const key = keyOf(people, h)
        const was = were.find((k) => k.key === key && apart(k.hamlet.hearth, h.hearth) < 1)
        const memory = this.memories.get(key) ?? noMemory()
        this.memories.set(key, memory)
        return was === undefined ? settle(h, memory, { g, people, here }) : renew(was, h, { g, people, here })
      }))
    }
  }

  leave(): void {
    this.known = null
    this.places.length = 0
  }

  /* A morning: all are in their houses, and come out one after the other. */
  dawn(): void {
    for (const { greeting, giving, memory } of this.places) {
      greeting.leave()
      giving.leave()
      Object.assign(memory, noMemory())
    }
    for (const who of this.all) {
      const { door, out } = who.home.hut
      who.put(door)
      who.hidden = true
      who.heed = 0
      who.load = null
      who.bears = null
      who.called = false
      who.does = 'inside'
      who.since = 0.01
      who.todo = [{ at: door, does: 'inside', lasts: who.draws.within(DAWN) }, { at: out, does: 'stand', lasts: who.draws.next() * 2 }]
    }
  }

  step(dt: number, guests: Guests): void {
    const { laid } = guests.table
    for (const place of this.places) {
      place.owed += dt
      if (place.owed >= FAR.step || !this.isFar(place.hamlet)) {
        this.goOn(place.owed, place, guests, laid)
        place.owed = 0
      }
    }
  }

  private isFar({ hearth, reach }: Hamlet): boolean {
    const { cx, cy } = this.here.view
    return Math.abs(hearth.col - cx) > FAR.cols + reach || Math.abs(hearth.row - cy) > FAR.rows + reach
  }

  private goOn(dt: number, place: Place, guests: Guests, laid: Comer['table']['laid']): void {
    const { pilot, ship } = guests
    const { memory, folk, hamlet, boats } = place
    place.manner = mannerOf(this.lean, memory.trust + memory.calm)
    place.greeting.step(dt, folk, guests.aloft ? null : pilot, place.manner)
    place.giving.step(dt, folk, guests, laid, place.manner)
    memory.calm = pilot !== null && apart(pilot, hamlet.hearth) < GREET.sees ? Math.min(WARMTH.most, memory.calm + dt * WARMTH.calm) : Math.max(0, memory.calm - dt * WARMTH.calm)
    for (const k of boats) {
      k.step(dt, this.here, this.tracks, guests.aloft && apart(k, ship) < HEED.ship)
    }
    for (const who of folk) {
      if (!this.heeds(dt, who, place, guests)) {
        this.live(dt, who, place, guests)
      }
    }
  }

  /* Whether she or he takes his mind off what he is at: he stands and looks, or comes nearer. */
  private heeds(dt: number, who: Person, place: Place, { ship, aloft, pilot }: Guests): boolean {
    const { draws, looks } = who
    const off = apart(who, ship)
    if (aloft && off < ROOM.under) {
      this.flee(dt, who, ship)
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
    if (aloft && off < HEED.ship) {
      who.late = who.late < 0 ? draws.within(HEED.late) : Math.max(0, who.late - dt)
      if (who.late === 0) {
        who.heed = Math.max(who.heed, draws.within(HEED.ship_s))
      }
    } else {
      who.late = -1
    }
    if (pilot !== null && !aloft && this.meets(dt, who, place, pilot, ship)) {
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
      who.load = who.load === 'hoe' ? null : who.load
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
      who.todo = errand(who, place)
      who.halt(dt)
      return
    }
    if (who.does === 'stand' || who.since === 0) {
      const top = stop.run === true ? PACE.run : who.called ? GIFT.pace : who.load === 'jar' || who.load === 'wood' ? PACE.laden : PACE.walk * (0.86 + (who.id % 5) * 0.07)
      if (apart(who, stop.at) > 2.4 && !who.go(dt, stop.at, top, this.here, ship)) {
        who.does = 'stand'
        who.since = 0
        who.load = stop.does === 'hoe' || stop.does === 'chop' ? 'hoe' : stop.does === 'draw' ? 'jar' : who.load
        return
      }
    }
    who.halt(dt)
    who.does = stop.does
    who.hidden = stop.does === 'inside'
    who.since += dt
    if (stop.to !== undefined) {
      who.lookAt(stop.to)
      who.face = stop.does === 'hoe' || stop.does === 'chop' ? 'side' : who.face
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
    who.load = done?.does === 'lay' ? null : stop?.does === 'lay' ? (stop.takes ?? null) : who.load === 'hoe' && stop?.does !== 'hoe' && done?.does !== 'hoe' ? null : who.load
  }

  /* `sleep`: how much of a sleep lies over the land; they go from it one after the other. */
  standing(p: Screen, t: number, sleep: number): Standing[] {
    const { here, figures } = this
    figures.begin(p, t)
    const goods = sleep > 0 ? [] : this.places.flatMap(({ hamlet, memory }) => memory.kept.map((k, n) => {
      const at = shelfOf(hamlet, n)
      return { row: at.row, paint: () => paintLoad(p, k, here.x(at.col), here.y(at.row, at.col), t) }
    }))
    const out: Standing[] = [...goods, ...(sleep > 0.5 ? [] : this.places.flatMap((k) => afloat(p, k.boats, here)))]
    for (const { folk } of this.places) {
      for (const who of folk) {
        const x = here.x(who.col)
        const y = here.flat(who.row)
        if (!who.hidden && x > -FAR.edge && x < p.w + FAR.edge && y > -FAR.edge && y < p.h + FAR.below && ((who.id * 37) % 100) / 100 >= sleep) {
          out.push(figures.of(who))
        }
      }
    }
    return out
  }

  /* The one seen at a place of the ground's picture, and how near he lets a stranger come. */
  at(x: number, y: number): Met | null {
    return this.found(x, y, () => true)
  }

  /* The same in a village that keeps something he handed to it. */
  owed(x: number, y: number): Met | null {
    return this.found(x, y, ({ giving }) => giving.owed !== null)
  }

  private found(x: number, y: number, which: (place: Place) => boolean): Met | null {
    for (const place of this.places) {
      const who = which(place) ? place.folk.find((k) => !k.hidden && Math.abs(k.col - x) < WHO.half && Math.abs(seenAt(this.here, k) - WHO.up - y) < WHO.high) : undefined
      if (who !== undefined) {
        return { at: who, near: Math.max(GIFT.beside + GIFT.before, place.manner.near * GIFT.from) }
      }
    }
    return null
  }

  /* He asks one of them for what he gave. */
  ask(at: Cell): void {
    const place = this.places.find(({ folk }) => folk.some((k) => k === at))
    place?.giving.returns(place.folk)
  }

  /* Not for them: he looks at it and shakes his head. */
  refuse(at: Cell): void {
    const who = this.all.find((k) => k === at)
    if (who !== undefined) {
      who.refuses = NO.lasts
    }
  }

  /* Whether a place is where they live, or one of them stands by it. */
  among(at: Cell): boolean {
    return this.places.some(({ hamlet, folk }) => apart(at, hamlet.hearth) < GIFT.far || folk.some((k) => apart(k, at) < GIFT.free * GIFT.far))
  }
}

/* He stands, or stays on his log, and looks there; some raise a hand. */
function watch(dt: number, who: Person, at: Cell): void {
  who.halt(dt)
  who.does = who.does === 'sit' ? 'sit' : 'stand'
  who.lookAt(at)
  who.waves = (who.id * 53) % 100 < HEED.waves * 100
}
