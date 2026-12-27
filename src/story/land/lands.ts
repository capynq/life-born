import type { RigPrep } from '../../render/closeBodyRig'
import type { Ages } from './aboard/ages/ages'
import { housesOf } from '../village/lay/houses'
import type { People, Rooted } from '../village/village'
import { Giftbook, keyOf, NOTHING, type Given } from '../village/gifts'
import { PATIENCE } from '../village/village.constants'
import { sending, villageBy } from '../village/sight'
import { carryInk, moved, rootedBy } from './edge/moved'
import { Pieces, type Piece } from './edge/pieces'
import { shiftOf } from './edge/spots'
import type { Ground, GroundAsk, Lit } from './ground/ground'
import { MIDDLE } from './ground/ground.constants'
import { drawnBack } from './ground/tide'
import { GroundDesk } from './groundDesk'
import type { Cell, Here } from './here'
import { RENEW } from './land.constants'
import type { Fall, News } from './ports'
import { heatOf } from './view/layGround'
import { stageOf, type KeptRiver } from '../river/keep/course'
import { isSeen } from '../river/keep/seenFrom'
import type { YonderAsk } from '../yonder/yonder'

/* What of a world changes its ground: its kind, whether green covers it, how warm it is, and which villages stand on it. */
const looksOf = ({ cls, look, tempK }: RigPrep, homes: string): string => `${cls}|${(look?.life ?? 0) >= RENEW.rung}|${Math.round(tempK / RENEW.warm)}|${homes}`

/* The villages of which anything may show about a place, as far as they change its ground: their age, how many houses each has and what they were given. */
const homesOf = (people: People | null, spot: number, given: Given): string => (people === null ? '' : [people.villages, people.ruins].map((all) => sending(all, spot).map((v) => `${v.id}:${v.era}:${housesOf(v.size)}:${Object.values(given[keyOf(people, v)] ?? {}).join('.')}`).join()).join('|'))

const cellOf = ({ col, row }: Cell): Cell => ({ col, row })

/* `find`: she may come down beside the cell that was asked for, at a marked place, at `home` or on a shore. */
type How = Pick<GroundAsk, 'find' | 'home' | 'marks' | 'yonder'>

/* Who hears of a ground and of its ages. */
interface Heirs {
  /* `fresh`: it is no other face of the ground she stands on, but a place she has come to. */
  landed(ground: Ground, fresh: boolean): void
  slept(ages: Ages): void
  /* The water has drawn back on the ground she stands on. */
  dried(ground: Ground): void
  /* The rivers that were made on a world and are at rest; `all`: with those that still run, as far as they have come. */
  rivers(world: Pick<Fall, 'sysId' | 'slot' | 'moon'>, all?: boolean): readonly KeptRiver[]
  /* The spots of a world where he did what lasts. */
  worked(world: Pick<Fall, 'sysId' | 'slot' | 'moon'>): readonly number[]
}

/* The ground under her, made once for a landing and made anew when the world itself has become another; while he is aboard its ages with it. */
export class Lands {
  was: Ground | null = null
  /* Who lives on this world, as far as this ground may show it: no village comes up under his boots. */
  people: People | null = null
  /* How much of the new ground has come through the old one. */
  show = 1
  /* A ground is being made. */
  busy = false
  private fall: Fall | null = null
  /* The world the ground was last asked for, and where she stood then: no tree comes up there. */
  private prep: RigPrep | null = null
  private looks = ''
  /* Who lived there when it was asked for, and what they had been given: what comes since is for the next ground. */
  private folk: People | null = null
  private gave: Given = NOTHING
  /* What was last asked of the villages: word of them comes far more seldom than a frame. */
  private told: { people: People | null; given: Given; homes: Map<number, string> } = { people: null, given: NOTHING, homes: new Map() }
  private clear: Cell = MIDDLE
  /* The villages she has seen on this world: each stays about its own fire, from whichever ground it is seen. */
  private known: readonly Rooted[] = []
  /* She stands here: a village grows round her, and a new one keeps away. */
  private stood: Cell | null = null
  /* Where she wants to come down, while it is not known yet whether a village stands near. */
  private due: { cell: number; how: How; left: number } | null = null
  /* What breaks this ground open, now and every time it is made anew. */
  private yonder: YonderAsk | undefined
  /* Where something of this world waits for her, and what breaks the ground open there. */
  private home: number | null = null
  private torn: YonderAsk | undefined
  /* How far the heat that will end its life shows, 0 to 1. On one world it only grows. */
  private heat = 0
  /* Where life began, while he is aboard and the ages are wanted. */
  private began: Cell | null = null
  /* So many rivers were at rest when they were asked for. */
  private atRest = 0
  /* The other grounds of this world that she may fly over to, and the one she has just come from. */
  readonly pieces = new Pieces()
  from: Ground | null = null
  /* Where she came down from space, once that is known: even in the open sea there is a dry place in its middle. What he had done on this world by then keeps its places dry too: while she is here nothing of the land changes. */
  private isle: number | undefined
  private worked: readonly number[] = []
  /* By each spot whose ground was asked for: the villages known by then, as they lie on it; none where he did what lasts, for that ground is known too. */
  private readonly before = new Map<number, readonly Rooted[]>()
  /* The sun over all of them, as it stood when she came. */
  private sun: Lit | null = null
  private readonly desk: GroundDesk

  constructor(private readonly here: Here, private readonly heirs: Heirs, readonly gifts = new Giftbook()) {
    this.desk = new GroundDesk({ landed: (g) => this.take(g), slept: (a) => heirs.slept(a), beside: (g) => this.stands(g), lost: (of) => (of === 'beside' ? this.pieces.fail() : void (this.busy &&= of !== 'ground')) })
  }

  get now(): Ground | null {
    return this.here.ground
  }

  /* The ground about a cell of a world, as `how` says: the marked place it lies at, else `home`, else the village and then the shore that is nearest to it. `yonder` breaks it open. */
  open(fall: Fall, cell: number, how: How, { lived, people, turn }: News): void {
    this.heat = heatOf(turn)
    this.fall = fall
    this.prep = fall.prep
    this.here.ground = null
    this.was = null
    this.show = 1
    this.clear = MIDDLE
    this.known = []
    this.stood = null
    this.from = null
    this.isle = undefined
    this.worked = this.heirs.worked(fall)
    this.sun = null
    this.before.clear()
    this.pieces.clear()
    this.desk.dropBeside()
    this.shut()
    this.people = people
    this.yonder = how.yonder
    this.home = how.home ?? null
    this.torn = how.yonder
    this.due = { cell, how, left: lived ? PATIENCE.landing : 0 }
    this.settle(0)
  }

  /* As they are told to a worker. */
  private rivers(all = false): KeptRiver[] {
    return this.fall === null ? [] : this.heirs.rivers(this.fall, all).map(({ id, course, spot, years, homes }) => ({ id, course, spot, years, ...(homes === undefined ? {} : { homes }) }))
  }

  /* A river changes every ground it is seen from: where it was not laid yet, how far it has come, and as it grows older. The ground it was set free on has it already. */
  private flows(spot: number): string {
    const { now } = this
    const here = now?.spot === spot
    return this.rivers(!here).filter((k) => isSeen(k, spot) && (!here || stageOf(k.years) > 0 || now.laid?.includes(k.id) === true)).map(({ id, years, course: { legs } }) => `${id}:${stageOf(years)}:${legs.at(-1)?.slice(-2).join('.') ?? ''}`).join()
  }

  /* Every river that is seen from there was laid with it. */
  private flowsOn({ spot, laid = [] }: Ground): boolean {
    return this.rivers(true).every((k) => !isSeen(k, spot) || laid.includes(k.id))
  }

  private looksAt(prep: RigPrep, spot: number, given = this.gifts.given): string {
    const { people } = this
    if (this.told.people !== people || this.told.given !== given) {
      this.told = { people, given, homes: new Map() }
    }
    const homes = this.told.homes.get(spot) ?? homesOf(people, spot, given)
    this.told.homes.set(spot, homes)
    return `${looksOf(prep, homes)}|${this.flows(spot)}`
  }

  private settle(dt: number): void {
    const { due, fall, people } = this
    if (due === null || fall === null) {
      return
    }
    due.left -= dt
    if (people !== null || due.left <= 0) {
      const { cell, how } = due
      this.due = null
      this.ask(fall, fall.prep, cell, { ...how, home: how.home ?? villageBy(people, cell)?.cell ?? null })
    }
  }

  private ask(fall: Fall, prep: RigPrep, cell: number, how: How): void {
    const { light, time, turn } = fall
    const { people, clear, known, stood, isle, worked, sun } = this
    this.prep = prep
    this.folk = people
    this.gave = this.gifts.given
    this.looks = this.looksAt(prep, cell)
    this.busy = true
    this.desk.ask({ prep, cell, ...how, people, light, time, turn, ship: clear, known, stood, given: this.gifts.given, rivers: this.rivers(), isle, worked, before: this.before.get(cell), sun })
  }

  /* He is aboard: the ages of this ground are made, for life that began at `from`, and again with every new ground. */
  board(from: Cell): void {
    this.began = cellOf(from)
    this.askAges()
  }

  shut(): void {
    this.began = null
    this.desk.dropAges()
  }

  private askAges(): void {
    const { fall, prep, now, began: from, clear, known, stood, people, yonder, isle, worked, sun } = this
    if (fall !== null && prep !== null && now !== null && from !== null) {
      this.atRest = this.heirs.rivers(fall).length
      const { light, time, turn } = fall
      this.desk.askAges({ prep, cell: now.spot, people, light, time, turn, ship: clear, known, stood, given: this.gifts.given, from, yonder, rivers: this.rivers(true), isle, worked, before: this.before.get(now.spot), sun })
    }
  }

  private take(ground: Ground): void {
    const { here } = this
    const old = here.ground
    this.busy = false
    this.sun ??= ground.light
    this.isle ??= ground.spot
    this.pieces.been.add(ground.spot)
    this.before.set(ground.spot, this.before.get(ground.spot) ?? [])
    if (old !== null) {
      ground.at = old.at
    }
    /* Word that came since is for the next ground. */
    this.people = this.folk
    this.was = old
    this.show = old === null ? 1 : 0
    here.ground = drawnBack(ground, this.heat)
    this.yonder = ground.yonder === undefined ? undefined : this.yonder
    if (this.prep !== null) {
      this.looks = this.looksAt(this.prep, ground.spot, this.gave)
    }
    this.heirs.landed(here.ground, old?.spot !== ground.spot)
  }

  /* The places she would rather come to than others: where she has been, and where something of hers is. */
  get steads(): Set<number> {
    return new Set([...this.pieces.been, ...(this.home === null ? [] : [this.home])])
  }

  /* Whether the ground there can be flown on to; if not it is made, one at a time. */
  ready(spot: number): boolean {
    const { fall, prep, now, pieces, clear, stood, isle, worked, sun } = this
    const piece = pieces.wants(spot)
    if (fall === null || prep === null || now === null) {
      return false
    }
    const looks = this.looksAt(prep, spot)
    if (piece?.looks !== looks && pieces.due === null && pieces.lost.get(spot) !== looks) {
      const by = shiftOf(now.spot, spot)
      const { light, time, turn } = fall
      pieces.due = { spot, looks }
      const known = pieces.homes(now, this.known).map((k) => rootedBy(k, by))
      this.before.set(spot, this.before.get(spot) ?? (worked.includes(spot) ? [] : known))
      this.desk.askBeside({
        prep, cell: spot, find: false, people: this.people, light, time, turn, ship: moved(clear, by), stood: stood === null ? null : moved(stood, by), given: this.gifts.given, rivers: this.rivers(true), sun,
        yonder: this.yonderOf(spot, piece), isle, worked, known, before: this.before.get(spot),
      })
    }
    return piece !== undefined && this.flowsOn(piece.ground)
  }

  private yonderOf(spot: number, piece?: Piece): YonderAsk | undefined {
    return piece?.yonder ?? (spot === this.home ? this.torn : undefined)
  }

  private stands(ground: Ground): void {
    const { pieces } = this
    const was = pieces.of(ground.spot)
    pieces.keep({ ground, looks: pieces.due?.looks ?? '', yonder: ground.yonder === undefined ? undefined : this.yonderOf(ground.spot, was) })
    pieces.due = null
  }

  /* She flies on over the end of this ground: the one there is under her now, and this one is kept as she leaves it. The way from the one to the other comes back. */
  cross(spot: number): Cell {
    const { now, pieces, looks, yonder, clear, stood } = this
    const next = pieces.take(spot)
    if (now === null || next === undefined) {
      return { col: 0, row: 0 }
    }
    const by = shiftOf(now.spot, spot)
    pieces.keep({ ground: now, looks: this.busy ? '' : looks, yonder })
    pieces.been.add(spot)
    this.desk.dropGround()
    this.busy = false
    this.was = null
    this.show = 1
    this.from = now
    this.looks = next.looks
    this.yonder = next.yonder
    this.clear = moved(clear, by)
    this.stood = stood === null ? null : moved(stood, by)
    this.known = pieces.homes(now, this.known).map((k) => rootedBy(k, by))
    next.ground.at = { col: now.at.col + by.col, row: now.at.row + by.row }
    this.here.ground = drawnBack(next.ground, this.heat)
    carryInk(now, this.here.ground, by)
    return by
  }

  /* At the loss itself no end is told any more: the water stays back until the ground is made anew. */
  private parch(turn: number | null): void {
    const ground = this.here.ground
    const heat = heatOf(turn)
    if (heat <= this.heat) {
      return
    }
    this.heat = heat
    if (ground === null) {
      return
    }
    this.here.ground = drawnBack(ground, this.heat)
    if (this.here.ground !== ground) {
      this.heirs.dried(this.here.ground)
    }
  }

  /* `prep` is the world as the sim has it now, `ship` where she stands. */
  step(dt: number, prep: RigPrep | null, ship: Cell, turn: number | null): void {
    this.parch(turn)
    const { now, fall } = this
    this.settle(dt)
    this.show = Math.min(1, this.show + dt / RENEW.fade)
    if (this.show >= 1) {
      this.was = null
    }
    if (fall !== null && prep !== null && now !== null && !this.busy && this.was === null && this.looksAt(prep, now.spot) !== this.looks) {
      this.clear = cellOf(ship)
      this.stood = this.clear
      this.known = this.pieces.homes(now, this.known)
      if (prep.cls !== this.prep?.cls) {
        this.heat = heatOf(turn)
      }
      this.ask(fall, prep, now.spot, { find: false, yonder: this.yonder })
      this.askAges()
    } else if (fall !== null && this.began !== null && this.heirs.rivers(fall).length !== this.atRest) {
      /* One has come to rest while he is aboard. */
      this.askAges()
    }
  }

  close(): void {
    this.pieces.clear()
    this.from = null
    this.desk.close()
  }
}
