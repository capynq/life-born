import { GIVEN, NO_ID, type Item, type Thing } from '../../hands/things/load'
import type { Cell, Here } from '../../land/here'
import { apart, offBy } from '../lay/lie'
import type { Hamlet } from '../village'
import type { Person } from '../folk/person'
import { before, layOf, standsFree, wayTo } from './before'
import type { Manner } from './manner'
import type { Crafts } from '../roles/crafts'
import { roleFor, type Kept, type Kin, type Role } from '../roles/role'
import { CHEER, HAND, HOP } from '../roles/roles.constants'
import type { Sparks } from '../roles/sparks'
import { GIFT, WARMTH } from './meet.constants'
import { owesThanks, type Memory } from './memory'
import { halfRing } from './ring'
import type { Home } from '../../suit/offer/given'

/* What lies about that he set down with his own hands, and how it is taken up and laid down. */
export interface Table {
  readonly laid: readonly Thing[]
  take(k: Thing): Item
  /* `by`: the key of the village that lays it down. */
  give(item: Item, at: Cell, by?: string): void
  /* What a village has sewn for him, for more than one thing of his; null: nothing. */
  sewn?(home: Home): Item | null
  /* Ages have gone over what lay there for him and from him. */
  forget(): void
}

/* Who has come: her place, the pilot when he is out of her, and what he has set down with his own hands. */
export interface Comer {
  ship: Cell
  pilot: Cell | null
  table: Table
  /* What he holds in his arms, and to whom he is going with it. */
  bears: Item | null
  aims: Cell | null
}

/* A thing on its way from his hands to theirs: from where on the picture, and how far it has come, 0 to 1. */
interface Flight {
  item: Item
  from: { x: number; y: number }
  to: Person
  /* What it will make of that one: his place is taken from the moment it leaves the hand. */
  role: Role
  t: number
}

/* The village he stands in, those who live there and what they can do. */
interface Host {
  readonly key: string
  readonly hamlet: Hamlet
  readonly folk: readonly Person[]
  readonly crafts: Crafts
}

/* What he gives makes someone of the one who takes it, at once: he hops, the others run up, one of them brings something back. Shy ones do not let him near: for them he lays it down. */
export class Giving {
  /* Who is under way for him: to what lies there, or with something for him. */
  private taker: Person | null = null
  private wants: Thing | null = null
  private wait = 0
  private answers = false
  /* The gift he has asked for again, on its way to him. */
  private back: Kept | null = null
  /* How long no one has gone with the thanks they owe him. */
  private idle = 0
  /* Where he stood when the giver last chose a place before him. */
  private asked: Cell | null = null
  flight: Flight | null = null

  private sews: Table['sewn']

  /* `kin` tells who is what there today. */
  constructor(private readonly place: Host, private readonly memory: Memory, private readonly kin: () => Kin, private readonly world: { here: Here; sparks: Sparks }) {}

  /* How many of those who live here by now are that, or will be in a moment. */
  private readonly count = (role: Role): number => this.place.folk.reduce((n, k) => (k.role === role ? n + 1 : n), this.flight?.role === role ? 1 : 0)

  /* What a thing would make of one of them; null when they have enough of those, or it is none of their things. */
  makes({ kind }: Pick<Item, 'kind'>): Role | null {
    return roleFor(kind, this.count, this.place.hamlet.huts.length)
  }

  /* `laid` is what lies on the table in this step, read once for all villages. */
  step(dt: number, { pilot: him, ship, table }: Comer, laid: Table['laid'], { near, warmth }: Manner): void {
    const { taker, flight } = this
    this.sews = (home) => table.sewn?.(home) ?? null
    if (flight !== null) {
      flight.t += dt / HAND.flies
      if (flight.t >= 1) {
        this.lands(flight, him)
      }
    }
    if (taker === null && this.remembers(dt, him)) {
      return
    }
    if (taker !== null) {
      this.goOn(taker, him ?? offBy(ship, 0, GIFT.steps * 2), near, table, laid)
    } else if (warmth < WARMTH.shy) {
      this.looks(dt, him, near, table, laid)
    }
  }

  private lands({ to, item, role }: Flight, him: Cell | null): void {
    this.flight = null
    this.becomes(to, item, role, him)
  }

  /* Thanks that something came between are brought all the same: by the one who stands there with them, else by another before long. Whether one goes now. */
  private remembers(dt: number, him: Cell | null): boolean {
    const { memory, place: { folk, hamlet } } = this
    const holds = this.holder
    if (holds !== null) {
      this.sends(holds)
      holds.set([])
      this.answers = true
      return true
    }
    const waits = him !== null && apart(him, hamlet.hearth) < GIFT.far && (owesThanks(memory) || this.sewn !== null)
    this.idle = waits ? this.idle + dt : 0
    const next = him !== null && this.idle > GIFT.late ? folk.filter((k) => !k.looks.child && !k.hidden && !k.called).sort((a, b) => apart(a, him) - apart(b, him)).at(0) : undefined
    if (next !== undefined) {
      this.thanks(next)
    }
    return next !== undefined
  }

  /* What they have sewn for him. */
  private get sewn(): Item | null {
    const { memory: { kept }, place: { key, folk, hamlet: { id, seed } } } = this
    return folk.length === 0 ? null : (this.sews?.({ key, id, seed, dye: folk[0].looks.dye.c, gifts: kept.length }) ?? null)
  }

  /* The one who has their thanks in his arms. */
  private get holder(): Person | null {
    const { memory: { jar }, place: { folk } } = this
    return jar === null ? null : folk.find((k) => k.bears === jar) ?? null
  }

  /* From now on that one is under way for him, and no longer for what lies anywhere. */
  private sends(who: Person): void {
    this.taker = who
    this.wants = null
    this.asked = null
    this.idle = 0
    who.called = true
  }

  /* What he has laid down for shy ones: with him close by they must first take heart. */
  private looks(dt: number, him: Cell | null, near: number, table: Table, laid: Table['laid']): void {
    const { folk, hamlet } = this.place
    const k = laid.find((q) => apart(q, hamlet.hearth) < GIFT.far && this.makes(q) !== null) ?? null
    if (k !== this.wants) {
      this.wants = k
      this.wait = k === null ? 0 : folk[0].draws.within(GIFT.soon)
    }
    if (k === null) {
      return
    }
    this.wait -= dt
    const dares = Math.min(1, Math.max(0, -this.wait) / GIFT.dares)
    if (this.wait > 0 || (him !== null && apart(him, k) < near * GIFT.free * (1 - dares))) {
      return
    }
    const next = this.freeBy(k).at(0)
    if (next !== undefined) {
      this.taker = next
      next.called = true
      next.load = null
      next.set([{ at: { col: k.col + (next.col < k.col ? -7 : 7), row: k.row + 1 }, does: 'lay', lasts: GIFT.stoop, to: k, then: () => {
        const role = this.makes(k)
        this.free(next)
        if (role !== null && table.laid.includes(k)) {
          this.becomes(next, table.take(k), role, him)
        }
      } }])
    }
  }

  /* Those who could become someone, the nearest first. */
  private freeBy(at: Cell): Person[] {
    return this.place.folk.filter((q) => !q.looks.child && !q.hidden && !q.called && q.role === null).sort((a, b) => apart(a, at) - apart(b, at))
  }

  /* He holds it out and that one takes it, whatever that one was fetching for him: another brings that. `from` is where it is seen. False when there is no place for it, and he keeps it. */
  hand(to: Person, item: Item, from: Flight['from']): boolean {
    const role = this.makes(item)
    if (this.flight !== null || role === null) {
      return false
    }
    if (this.taker === to) {
      this.free(to)
    }
    to.called = true
    to.bears = null
    to.set([])
    this.flight = { item, from, to, role, t: 0 }
    return true
  }

  /* From now on it is theirs, and has no number of a ground any more. */
  private keeps({ kind, shape }: Item, who: Person, role: Role): void {
    who.role = role
    this.memory.kept.push({ item: { kind, shape, id: NO_ID }, by: who.id, role })
  }

  /* From now on he is someone: it is seen at once, and he goes to work. */
  private becomes(who: Person, item: Item, role: Role, him: Cell | null): void {
    const { memory, place: { crafts }, world: { sparks } } = this
    this.keeps(item, who, role)
    memory.trust = Math.min(1, memory.trust + WARMTH.gift)
    who.heed = 0
    who.load = null
    who.called = true
    who.hop.start(HOP.falls.length, 0, sparks.calm ? HOP.calm : HOP.strong)
    sparks.fly('change', role, who, HAND.from)
    who.set([{ at: who, does: 'stand', lasts: HAND.stands, to: him ?? undefined, then: () => {
      who.called = false
      who.set(crafts.todo(who, true) ?? [])
    } }])
    this.cheers(who, him)
  }

  /* Some run up and hop with him; one of them then goes for something to give in return. */
  private cheers(who: Person, him: Cell | null): void {
    const { folk } = this.place
    const near = folk.filter((k) => k !== who && !k.hidden && !k.called && apart(k, who) < CHEER.far).sort((a, b) => apart(a, who) - apart(b, who)).slice(0, CHEER.most)
    const giver = this.taker === null ? near.filter((k) => !k.looks.child).at(-1) : undefined
    const places = halfRing(who, him, near, (at) => standsFree(this.world.here, this.place.hamlet, at))
    near.forEach((k, n) => {
      k.called = true
      k.load = null
      k.set([{ at: places[n] ?? k, does: 'stand', lasts: k.draws.within(CHEER.stays), to: who, run: true, begins: () => k.hop.start(2, n * CHEER.late), then: () => {
        k.called = false
        if (k === giver && this.taker === null && this.holder === null && owesThanks(this.memory)) {
          this.thanks(k)
        }
      } }])
    })
  }

  private thanks(who: Person): void {
    const { memory } = this
    const { hut } = who.home
    this.sends(who)
    who.load = null
    who.set([
      { at: hut.out, does: 'stand', lasts: 0, run: true },
      { at: hut.door, does: 'inside', lasts: who.draws.within(GIFT.fetch), then: () => {
        memory.jar ??= this.sewn ?? { kind: memory.thanks.brought % 2 === 0 ? 'sheaf' : 'jar', shape: 0, id: GIVEN }
        who.bears = memory.jar
        this.answers = true
      } },
      { at: hut.out, does: 'stand', lasts: 0 },
    ])
  }

  /* Whether that one still has something of his from this very day. */
  owes = (who: Person): boolean => this.back === null && this.memory.kept.some((k) => k.by === who.id)

  /* He asks for it: that one brings it and lays it before him, and is what he was before. */
  returns(who: Person): void {
    const kept = this.memory.kept.find((k) => k.by === who.id)
    const holds = this.holder
    if (kept === undefined || this.back !== null) {
      return
    }
    const { taker } = this
    if (taker !== null) {
      this.free(taker)
      if (taker !== who && taker === holds) {
        /* He waits with the thanks in his arms until this is done. */
        taker.called = true
        taker.bears = this.memory.jar
        taker.set([{ at: taker, does: 'stand', lasts: Infinity }])
      }
    }
    this.sends(who)
    who.load = null
    who.bears = kept.item
    who.set([])
    this.back = kept
    this.answers = true
  }

  /* The last of the way goes to where he stands, wherever that is by now. */
  private goOn(who: Person, him: Cell, near: number, table: Table, laid: Table['laid']): void {
    if (this.wants !== null && !laid.includes(this.wants)) {
      this.free(who)
      return
    }
    if (!this.answers) {
      return
    }
    const { stop } = who
    const moved = stop?.does === 'lay' && who.since === 0 && this.asked !== null && apart(this.asked, him) > GIFT.steps
    if (stop !== undefined && !moved) {
      return
    }
    this.asked = { col: him.col, row: him.row }
    const at = before(this.world.here, this.place.hamlet, { him, who, far: Math.max(GIFT.beside, near) + GIFT.before })
    const way = wayTo(at, him)
    who.set([
      { at, does: 'lay', lasts: GIFT.lay, to: { col: him.col, row: him.row }, then: () => {
        if (who.bears !== null) {
          table.give(who.bears, layOf(at, him), this.place.key)
          this.lose(who)
        }
        who.bears = null
        this.answers = false
      } },
      { at: offBy(at, -way * GIFT.steps, 0), does: 'stand', lasts: who.draws.within(GIFT.stays), to: { col: him.col, row: him.row }, then: () => this.free(who) },
    ])
  }

  /* What he has back is a gift no more; what they brought him of their own is their thanks. */
  private lose(who: Person): void {
    const { back, memory } = this
    if (back !== null) {
      memory.kept.splice(memory.kept.indexOf(back), 1)
      memory.trust = Math.max(0, memory.trust - WARMTH.gift)
      who.role = this.kin()[who.id] ?? null
      this.place.crafts.gone(who)
      this.back = null
    } else {
      /* What they sewed for a deed of his is no thanks for a thing. */
      memory.thanks.brought += owesThanks({ ...memory, jar: null }) ? 1 : 0
      memory.jar = null
    }
  }

  /* The nights run over what still lies before them: it makes someone too. What they have no use for they leave there. */
  inherits(k: Thing, table: Table): void {
    const role = this.makes(k)
    const who = role === null ? undefined : this.place.folk.find((q) => q.role === null && !q.looks.child)
    if (role !== null && who !== undefined) {
      this.keeps(table.take(k), who, role)
    }
  }

  /* Whatever was under way is over; what is in the air is theirs. */
  leave(): void {
    if (this.flight !== null) {
      this.lands(this.flight, null)
    }
    for (const who of [this.taker, this.holder]) {
      if (who !== null) {
        this.free(who)
      }
    }
    this.wants = null
  }

  private free(who: Person): void {
    who.called = false
    who.bears = null
    who.set([])
    this.taker = null
    this.back = null
    this.wants = null
    this.answers = false
  }
}
