import type { RigPrep } from '../../render/closeBodyRig'
import type { Ages } from './aboard/ages/ages'
import type { Ground, GroundAsk } from './ground/ground'
import { MIDDLE } from './ground/ground.constants'
import { GroundDesk } from './groundDesk'
import type { Cell, Here } from './here'
import { RENEW } from './land.constants'
import type { Fall } from './ports'

/* What of a world changes its ground: its kind, whether green covers it, and how warm it is. */
const looksOf = ({ cls, look, tempK }: RigPrep): string => `${cls}|${(look?.life ?? 0) >= RENEW.rung}|${Math.round(tempK / RENEW.warm)}`

const cellOf = ({ col, row }: Cell): Cell => ({ col, row })

/* Who hears of a ground and of its ages. */
interface Heirs {
  landed(ground: Ground): void
  slept(ages: Ages): void
}

/* The ground under her, made once for a landing and made anew when the world itself has become another; while he is aboard its ages with it. */
export class Lands {
  was: Ground | null = null
  /* How much of the new ground has come through the old one. */
  show = 1
  private fall: Fall | null = null
  /* The world the ground was last asked for, and where she stood then: no tree comes up there. */
  private prep: RigPrep | null = null
  private looks = ''
  private clear: Cell = MIDDLE
  private asked = false
  /* Where life began, while he is aboard and the ages are wanted. */
  private from: Cell | null = null
  private readonly desk: GroundDesk

  constructor(private readonly here: Here, private readonly heirs: Heirs) {
    this.desk = new GroundDesk((g) => this.take(g), (a) => heirs.slept(a))
  }

  get now(): Ground | null {
    return this.here.ground
  }

  /* The ground about a cell of a world: with `marks` the marked place it lies at, else `home`, else the shore that is nearest to it. */
  open(fall: Fall, cell: number, home: number | null, marks: boolean): void {
    this.fall = fall
    this.here.ground = null
    this.was = null
    this.show = 1
    this.clear = MIDDLE
    this.shut()
    this.ask(fall, fall.prep, cell, { find: true, home, marks })
  }

  private ask({ light, time, turn }: Fall, prep: RigPrep, cell: number, how: Pick<GroundAsk, 'find' | 'home' | 'marks'>): void {
    this.prep = prep
    this.looks = looksOf(prep)
    this.asked = true
    this.desk.ask({ prep, cell, ...how, light, time, turn, ship: this.clear })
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
    const { fall, prep, now, from, clear } = this
    if (fall !== null && prep !== null && now !== null && from !== null) {
      const { light, time, turn } = fall
      this.desk.askAges({ prep, cell: now.spot, light, time, turn, ship: clear, from })
    }
  }

  private take(ground: Ground): void {
    const { here } = this
    const first = here.ground === null
    this.asked = false
    this.was = here.ground
    this.show = first ? 1 : 0
    here.ground = ground
    if (first) {
      this.heirs.landed(ground)
    }
  }

  /* `prep` is the world as the sim has it now, `ship` where she stands. */
  step(dt: number, prep: RigPrep | null, ship: Cell): void {
    const { now, fall } = this
    this.show = Math.min(1, this.show + dt / RENEW.fade)
    if (this.show >= 1) {
      this.was = null
    }
    if (prep !== null && now !== null && fall !== null && !this.asked && this.was === null && looksOf(prep) !== this.looks) {
      this.clear = cellOf(ship)
      this.ask(fall, prep, now.spot, { find: false })
      this.askAges()
    }
  }

  close(): void {
    this.desk.close()
  }
}
