import { GIVEN, type Item, type Thing } from '../../hands/things/load'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { inHomes } from '../homes'
import { apart, offBy } from '../lay/lie'
import type { Hamlet } from '../village'
import type { Person, Stop } from '../folk/person'
import type { Manner } from './manner'
import { GIFT, WARMTH } from './meet.constants'
import { shelfOf, type Memory } from './memory'

/* What lies about that he set down with his own hands, and how it is taken up and laid down. */
export interface Table {
  readonly laid: readonly Thing[]
  take(k: Thing): Item
  give(item: Item, at: Cell): void
  /* Ages have gone over what lay there for him and from him. */
  forget(): void
}

/* Who has come: her place, the pilot when he is out of her, and what he has set down with his own hands. */
export interface Comer {
  ship: Cell
  pilot: Cell | null
  table: Table
}

const wayTo = (at: Cell, him: Cell): number => (him.col > at.col ? 1 : -1)
/* Where one who stands there lays a thing for him. */
const layOf = (at: Cell, him: Cell): Cell => offBy(at, wayTo(at, him) * GIFT.before, 1)

/* A thing set down for a village: one comes for it and carries it to the fire, others come to look, and he brings something back. */
export class Giving {
  private taker: Person | null = null
  private wants: Thing | null = null
  private wait = 0
  private answers = false
  /* Where he stood when the giver last chose a place before him. */
  private asked: Cell | null = null

  constructor(private readonly place: { readonly hamlet: Hamlet }, private readonly memory: Memory, private readonly here: Here) {}

  /* `laid` is what lies on the table in this step, read once for all villages. */
  step(dt: number, folk: readonly Person[], { pilot: him, ship, table }: Comer, laid: Table['laid'], { near }: Manner): void {
    const { taker, wants } = this
    if (taker !== null) {
      this.goOn(taker, him ?? offBy(ship, 0, GIFT.steps * 2), near, table, laid)
      return
    }
    const k = laid.find((q) => apart(q, this.place.hamlet.hearth) < GIFT.far) ?? null
    if (k !== wants) {
      this.wants = k
      this.wait = k === null ? 0 : folk[0].draws.within(GIFT.soon)
    }
    if (k === null) {
      return
    }
    /* With him close by, the shy must first take heart. */
    this.wait -= dt
    const dares = Math.min(1, Math.max(0, -this.wait) / GIFT.dares)
    if (him !== null && apart(him, k) < near * GIFT.free * (1 - dares)) {
      return
    }
    const next = this.wait > 0 ? undefined : folk.filter((q) => !q.looks.child && !q.hidden).sort((a, b) => apart(a, k) - apart(b, k)).at(0)
    if (next !== undefined) {
      this.send(next, k, folk, table)
    }
  }

  private send(who: Person, k: Thing, folk: readonly Person[], table: Table): void {
    const { place: { hamlet }, memory } = this
    const shelf = shelfOf(hamlet, memory.kept.length)
    const side = who.col < k.col ? -7 : 7
    this.taker = who
    who.called = true
    who.load = null
    who.set([
      { at: { col: k.col + side, row: k.row + 1 }, does: 'lay', lasts: GIFT.stoop, to: k, then: () => {
        who.bears = table.take(k)
        this.wants = null
      } },
      { at: offBy(shelf, -6, 4), does: 'lay', lasts: GIFT.lay, to: shelf, then: () => {
        if (who.bears !== null) {
          memory.kept.push(who.bears)
          memory.kept.splice(0, memory.kept.length - GIFT.kept)
          memory.trust = Math.min(1, memory.trust + WARMTH.gift)
        }
        who.bears = null
        gather(folk, who, shelf)
      } },
      { at: who.home.hut.out, does: 'stand', lasts: 0 },
      { at: who.home.hut.door, does: 'inside', lasts: who.draws.within(GIFT.fetch), then: () => {
        who.bears = { kind: memory.kept.length % 2 === 1 ? 'sheaf' : 'jar', shape: 0, id: GIVEN }
        this.answers = true
      } },
      { at: who.home.hut.out, does: 'stand', lasts: 0 },
    ])
  }

  /* The last thing he handed them that they still have; none while one of them is under way for him. */
  get owed(): Item | null {
    return this.taker === null ? (this.memory.kept.filter((k) => k.given === true).at(-1) ?? null) : null
  }

  /* He asks for it: one takes it from the fire and lays it before him, and they trust him so much the less. */
  returns(folk: readonly Person[]): void {
    const { owed, place: { hamlet }, memory } = this
    const at = owed === null ? null : shelfOf(hamlet, memory.kept.indexOf(owed))
    const who = at === null ? undefined : folk.filter((q) => !q.looks.child && !q.hidden).sort((a, b) => apart(a, at) - apart(b, at)).at(0)
    if (owed === null || at === null || who === undefined) {
      return
    }
    this.taker = who
    this.wants = null
    this.asked = null
    who.called = true
    who.load = null
    who.set([{ at: offBy(at, -6, 4), does: 'lay', lasts: GIFT.lay, to: at, then: () => {
      memory.kept.splice(memory.kept.indexOf(owed), 1)
      memory.trust = Math.max(0, memory.trust - WARMTH.gift)
      who.bears = owed
      this.answers = true
    } }])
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
    const at = this.before(him, who, Math.max(GIFT.beside, near) + GIFT.before)
    const way = wayTo(at, him)
    who.set([
      { at, does: 'lay', lasts: GIFT.lay, to: { col: him.col, row: him.row }, then: () => {
        if (who.bears !== null) {
          table.give(who.bears, layOf(at, him))
        }
        who.bears = null
        this.answers = false
      } },
      { at: offBy(at, -way * GIFT.steps, 0), does: 'stand', lasts: who.draws.within(GIFT.stays), to: { col: him.col, row: him.row }, then: () => this.free(who) },
    ])
  }

  /* The place before him that is nearest to the one who comes, with no wall between the two and not hidden behind one. */
  private before(him: Cell, who: Cell, far: number): Cell {
    const first = Math.atan2((who.row - him.row) / FORE, who.col - him.col)
    let open: Cell | null = null
    for (let n = 0; n < GIFT.turns; n++) {
      const a = first + (n % 2 === 0 ? 1 : -1) * Math.ceil(n / 2) * ((Math.PI * 2) / GIFT.turns)
      const on = (k: number): Cell => offBy(him, Math.cos(a) * far * k, Math.sin(a) * far * k)
      if (GIFT.clear.every((k) => !inHomes([this.place.hamlet], on(k)))) {
        if (this.here.shows(on(1)) && this.here.shows(layOf(on(1), him))) {
          return on(1)
        }
        open ??= on(1)
      }
    }
    return open ?? who
  }

  /* Whatever was under way is over. */
  leave(): void {
    if (this.taker !== null) {
      this.free(this.taker)
    }
    this.wants = null
  }

  private free(who: Person): void {
    who.called = false
    who.bears = null
    who.set([])
    this.taker = null
    this.wants = null
    this.answers = false
  }
}

/* Those who are about come to see what it is. */
function gather(folk: readonly Person[], who: Person, shelf: Cell): void {
  const free = folk.filter((k) => k !== who && !k.hidden && !k.called && k.bears === null).sort((a, b) => apart(a, shelf) - apart(b, shelf)).slice(0, GIFT.lookers)
  free.forEach((k, n) => {
    const a = 0.3 + (n / GIFT.lookers) * 2.9 + k.draws.next() * 0.3
    const look: Stop = { at: offBy(shelf, Math.cos(a) * (GIFT.ring + (n % 2) * 5), Math.sin(a) * (GIFT.ring + (n % 2) * 5)), does: 'stand', lasts: k.draws.within(GIFT.looks), to: shelf }
    k.load = null
    k.set([look])
  })
}
