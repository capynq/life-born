import type { Screen } from '../../base/screen'
import { seenAt, type Met } from '../../hands/bench'
import { ARM } from '../../hands/hands.constants'
import type { Item } from '../../hands/things/load'
import type { Ground } from '../../land/ground/ground'
import type { Cell, Here, Standing } from '../../land/here'
import type { Tracks } from '../../land/view/tracks'
import { moved } from '../../land/edge/moved'
import { apart } from '../lay/lie'
import { Giftbook, keyOf } from '../gifts'
import type { Hamlet, People } from '../village'
import type { Comer, Table } from '../meet/giving'
import { isShy, nearTo, offeredTo, takerOf, type Taker } from '../meet/offer'
import { mannerOf } from '../meet/manner'
import { memoryOf, type Memory } from '../meet/memory'
import { GIFT, GREET, WARMTH, WHO } from '../meet/meet.constants'
import { madeIn } from '../roles/paintMade'
import { HAND } from '../roles/roles.constants'
import { Sparks } from '../roles/sparks'
import { afloat } from './boats'
import { Day, type Guests, type Minds } from './day/day'
import { DAWN, FAR, HEED, NO } from './folk.constants'
import { Figures } from './figures'
import type { Person } from './person'
import { renew, settle, type Place } from './place'

/* The people of the villages on a ground, each about his own day. */
export class Folk {
  readonly places: Place[] = []
  /* Something takes this one's mind off all else, and leads him. */
  minds: Minds = null
  private known: Ground | null = null
  /* Their nature: drive less caution. */
  private lean = 0
  /* What each village keeps of him, for as long as one is here. */
  private readonly memories = new Map<string, Memory>()

  /* The one who waits for what he holds out. */
  private offered: Person | null = null
  private readonly figures: Figures
  private readonly day: Day

  constructor(private readonly here: Here, private readonly tracks: Tracks, private readonly gifts = new Giftbook(), private readonly sparks = new Sparks(null, false)) {
    this.figures = new Figures(here)
    this.day = new Day(here)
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
    const { here, sparks } = this
    const were = this.places.splice(0)
    const same = (k: Place, h: Hamlet): boolean => people !== null && k.key === keyOf(people, h) && apart(k.hamlet.hearth, h.hearth) < 1
    were.filter((k) => !g.hamlets.some((h) => same(k, h))).forEach(({ giving }) => giving.leave())
    if (people !== null) {
      this.lean = people.lean
      this.places.push(...g.hamlets.map((h) => {
        const key = keyOf(people, h)
        const was = were.find((k) => same(k, h))
        const memory = this.memories.get(key) ?? memoryOf(this.gifts.freshOf(key), this.gifts.tallyOf(key))
        this.memories.set(key, memory)
        const ways = { g, people, here, sparks, kin: () => this.gifts.kin(key) }
        return was === undefined ? settle(h, memory, ways) : renew(was, h, ways)
      }))
    }
  }

  /* The same people on a ground that lies `by` from this one: what they are at with their hands they begin anew. */
  carry(by: Cell): void {
    this.offered = null
    for (const place of this.places) {
      place.greeting.leave()
      place.giving.leave()
      place.crafts.clear()
      place.hamlet = { ...place.hamlet, hearth: moved(place.hamlet.hearth, by) }
      place.folk.forEach((k) => k.carry(by))
      place.boats.forEach((k) => k.carry(by))
    }
  }

  leave(): void {
    this.known = null
    this.offered = null
    this.places.forEach(({ giving }) => giving.leave())
    this.places.length = 0
  }

  /* The days run: no one who comes after knows him, but what each village was given stays with it, what still lies before them too. */
  forget(table: Table): void {
    for (const { hamlet, giving } of this.places) {
      giving.leave()
      for (const k of table.laid.filter((q) => apart(q, hamlet.hearth) < GIFT.far)) {
        giving.inherits(k, table)
      }
    }
    table.forget()
    this.gifts.age()
    for (const memory of this.memories.values()) {
      Object.assign(memory, { trust: 0, calm: 0, jar: null })
    }
  }

  /* A morning: all are in their houses, and come out one after the other. */
  dawn(): void {
    for (const { greeting, giving, crafts } of this.places) {
      greeting.leave()
      giving.leave()
      crafts.clear()
    }
    for (const who of this.all) {
      const { door, out } = who.home.hut
      who.put(door)
      who.hidden = true
      who.swims = false
      who.heed = 0
      who.load = null
      who.bears = null
      who.called = false
      who.bright = false
      who.does = 'inside'
      who.since = 0.01
      who.todo = [{ at: door, does: 'inside', lasts: who.draws.within(DAWN) }, { at: out, does: 'stand', lasts: who.draws.next() * 2 }]
    }
  }

  step(dt: number, guests: Guests): void {
    const { laid } = guests.table
    this.offered = guests.aloft ? null : offeredTo(this.places, guests, this.offered)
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
    place.giving.step(dt, guests, laid, place.manner)
    place.crafts.step(dt, pilot)
    memory.calm = pilot !== null && apart(pilot, hamlet.hearth) < GREET.sees ? Math.min(WARMTH.most, memory.calm + dt * WARMTH.calm) : Math.max(0, memory.calm - dt * WARMTH.calm)
    for (const k of boats) {
      k.step(dt, this.here, this.tracks, guests.aloft && apart(k, ship) < HEED.ship)
    }
    for (const who of folk) {
      who.hop.step(dt)
      this.day.step(dt, who, place, guests, who === this.offered, this.minds)
    }
  }

  /* `sleep`: how much of a sleep lies over the land; they go from it one after the other. */
  standing(p: Screen, t: number, sleep: number): Standing[] {
    const { here, figures } = this
    figures.begin(p, t)
    const out: Standing[] = [...(sleep > 0 ? [] : this.places.flatMap((k) => madeIn(p, k, here, t))), ...(sleep > 0.5 ? [] : this.places.flatMap((k) => afloat(p, k.boats, here)))]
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

  /* The same, if he gave that one something today. */
  owed(x: number, y: number): Met | null {
    return this.found(x, y, ({ giving }, who) => giving.owes(who))
  }

  /* The same within reach of him, for the key. */
  owedBy(from: Cell): Met | null {
    for (const place of this.places) {
      const who = place.folk.find((k) => place.giving.owes(k) && !k.hidden && apart(k, from) < HAND.reach)
      if (who !== undefined) {
        return { at: who, near: nearTo(place) }
      }
    }
    return null
  }

  private found(x: number, y: number, which: (place: Place, who: Person) => boolean): Met | null {
    for (const place of this.places) {
      const who = place.folk.find((k) => which(place, k) && !k.hidden && Math.abs(k.col - x) < WHO.half && Math.abs(seenAt(this.here, k) - WHO.up - y) < WHO.high)
      if (who !== undefined) {
        return { at: who, near: isShy(place) || place.giving.owes(who) ? nearTo(place) : HAND.reach }
      }
    }
    return null
  }

  /* From farther off, or among shy ones: the nearest it could make someone of. */
  wouldTake(item: Pick<Item, 'kind'>, from: Cell, far: number): Taker | null {
    return takerOf(this.places, item, from, far)
  }

  /* He asks one of them for what he gave. */
  ask(at: Cell): void {
    const place = this.places.find(({ folk }) => folk.some((k) => k === at))
    const who = place?.folk.find((k) => k === at)
    if (who !== undefined) {
      place?.giving.returns(who)
    }
  }

  waiting(): Met | null {
    return this.offered === null ? null : { at: this.offered, near: HAND.reach }
  }

  /* Who waits for what he holds, and what it would make of that one: null when it would nothing. */
  waits(item: Pick<Item, 'kind'>): Taker | null {
    const { offered: at } = this
    const place = at === null ? undefined : this.places.find(({ folk }) => folk.includes(at))
    return at === null || place === undefined ? null : { at, near: HAND.sees + HAND.stays, role: place.giving.makes(item) }
  }

  /* He holds it out to the one who waits for it, seen at `from`. Whether it was taken; null when no one is there to take or refuse it. */
  take(item: Item, pilot: Cell, from: { x: number; y: number }): boolean | null {
    const { offered: who } = this
    const place = who === null ? undefined : this.places.find(({ folk }) => folk.includes(who))
    if (who === null || place === undefined || apart(who, pilot) > HAND.reach + 1 || who.refuses > 0) {
      return null
    }
    if (who.role !== null || who.looks.child || !place.giving.hand(who, item, from)) {
      this.refuse(who)
      return false
    }
    this.offered = null
    return true
  }

  flying(): Item[] {
    return this.places.flatMap(({ giving: { flight } }) => (flight === null ? [] : [flight.item]))
  }

  /* Not for them: he looks at it and shakes his head. */
  refuse(at: Cell): void {
    const who = this.all.find((k) => k === at)
    if (who !== undefined) {
      who.refuses = NO.lasts
    }
  }

  /* Whether a place is where they live, or one of them stands by it. */
  beside(at: Cell): boolean {
    return this.all.some((k) => !k.hidden && apart(k, at) < ARM.reach)
  }

  among(at: Cell): boolean {
    return this.places.some(({ hamlet, folk }) => apart(at, hamlet.hearth) < GIFT.far || folk.some((k) => apart(k, at) < GIFT.free * GIFT.far))
  }
}
