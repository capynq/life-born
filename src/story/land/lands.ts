import type { RigPrep } from '../../render/closeBodyRig'
import type { Ages } from './aboard/ages/ages'
import { housesOf } from '../village/lay/houses'
import { rootedOf } from '../village/lay/stands'
import type { People, Rooted } from '../village/village'
import { Giftbook, keyOf, NOTHING, type Given } from '../village/gifts'
import { PATIENCE } from '../village/village.constants'
import { inSight, villageBy } from '../village/sight'
import type { Ground, GroundAsk } from './ground/ground'
import { MIDDLE } from './ground/ground.constants'
import { drawnBack } from './ground/tide'
import { GroundDesk } from './groundDesk'
import type { Cell, Here } from './here'
import { RENEW } from './land.constants'
import type { Fall, News } from './ports'
import { heatOf } from './view/layGround'
import { stageOf, type KeptRiver } from '../river/keep/course'
import type { YonderAsk } from '../yonder/yonder'

/* What of a world changes its ground: its kind, whether green covers it, how warm it is, and which villages stand on it. */
const looksOf = ({ cls, look, tempK }: RigPrep, homes: string): string => `${cls}|${(look?.life ?? 0) >= RENEW.rung}|${Math.round(tempK / RENEW.warm)}|${homes}`

/* The villages about a place as far as they change its ground: their age, how many houses each has and what they were given. */
const homesOf = (people: People | null, spot: number, given: Given): string => (people === null ? '' : [people.villages, people.ruins].map((all) => inSight(all, spot).map((v) => `${v.id}:${v.era}:${housesOf(v.size)}:${Object.values(given[keyOf(people, v)] ?? {}).join('.')}`).join()).join('|'))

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
  private told: { people: People | null; spot: number; given: Given; homes: string } = { people: null, spot: -1, given: NOTHING, homes: '' }
  private clear: Cell = MIDDLE
  /* The villages that lay here when it was last asked for: each stays about its own fire. */
  private known: readonly Rooted[] = []
  /* She stands here: a village grows round her, and a new one keeps away. */
  private stood: Cell | null = null
  /* Where she wants to come down, while it is not known yet whether a village stands near. */
  private due: { cell: number; how: How; left: number } | null = null
  /* What breaks this ground open, now and every time it is made anew. */
  private yonder: YonderAsk | undefined
  /* How far the heat that will end its life shows, 0 to 1. On one world it only grows. */
  private heat = 0
  /* Where life began, while he is aboard and the ages are wanted. */
  private from: Cell | null = null
  /* So many rivers were at rest when they were asked for. */
  private atRest = 0
  private readonly desk: GroundDesk

  constructor(private readonly here: Here, private readonly heirs: Heirs, readonly gifts = new Giftbook()) {
    this.desk = new GroundDesk((g) => this.take(g), (a) => heirs.slept(a))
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
    this.shut()
    this.people = people
    this.yonder = how.yonder
    this.due = { cell, how, left: lived ? PATIENCE.landing : 0 }
    this.settle(0)
  }

  /* As they are told to a worker. */
  private rivers(all = false): KeptRiver[] {
    return this.fall === null ? [] : this.heirs.rivers(this.fall, all).map(({ id, course, spot, years, homes }) => ({ id, course, spot, years, ...(homes === undefined ? {} : { homes }) }))
  }

  /* A river changes its ground as it grows older. */
  private flows(spot: number): string {
    return this.rivers().filter((k) => k.spot === spot && stageOf(k.years) > 0).map((k) => stageOf(k.years)).join()
  }

  private looksAt(prep: RigPrep, spot: number, given = this.gifts.given): string {
    const { people, told } = this
    if (told.people !== people || told.spot !== spot || told.given !== given) {
      this.told = { people, spot, given, homes: homesOf(people, spot, given) }
    }
    return `${looksOf(prep, this.told.homes)}|${this.flows(spot)}`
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

  private ask({ light, time, turn }: Fall, prep: RigPrep, cell: number, how: How): void {
    const { people, clear, known, stood } = this
    this.prep = prep
    this.folk = people
    this.gave = this.gifts.given
    this.looks = this.looksAt(prep, cell)
    this.busy = true
    this.desk.ask({ prep, cell, ...how, people, light, time, turn, ship: clear, known, stood, given: this.gifts.given, rivers: this.rivers() })
  }

  /* He is aboard: the ages of this ground are made, for life that began at `from`, and again with every new ground. */
  board(from: Cell): void {
    this.from = cellOf(from)
    this.askAges()
  }

  shut(): void {
    this.from = null
    this.desk.dropAges()
  }

  private askAges(): void {
    const { fall, prep, now, from, clear, known, stood, people, yonder } = this
    if (fall !== null && prep !== null && now !== null && from !== null) {
      this.atRest = this.heirs.rivers(fall).length
      const { light, time, turn } = fall
      this.desk.askAges({ prep, cell: now.spot, people, light, time, turn, ship: clear, known, stood, given: this.gifts.given, from, yonder, rivers: this.rivers(true) })
    }
  }

  private take(ground: Ground): void {
    const { here } = this
    const old = here.ground
    this.busy = false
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
      this.known = [...now.hamlets, ...now.ruins].map(rootedOf)
      if (prep.cls !== this.prep?.cls) {
        this.heat = heatOf(turn)
      }
      this.ask(fall, prep, now.spot, { find: false, yonder: this.yonder })
      this.askAges()
    } else if (fall !== null && this.from !== null && this.heirs.rivers(fall).length !== this.atRest) {
      /* One has come to rest while he is aboard. */
      this.askAges()
    }
  }

  close(): void {
    this.desk.close()
  }
}
