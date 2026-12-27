import type { Input } from '../../flight/input'
import { Passed } from '../../base/passed'
import type { Fault } from '../faults/faultPlan'
import type { Faults } from '../faults/faults'
import type { Plan, Spot } from '../plans/plan'
import type { Relay } from '../relay/relay'
import { SETS } from '../relay/relay.constants'
import { risesTo } from '../walk/leap'
import { standAt } from '../walk/roads'
import { still, type Asked, type Walker } from '../walk/walker'
import { isJob, type Job, type Yard } from '../yard/yard'
import type { Carry } from './carry'
import { ARM, type Load } from './carry.constants'
import { WEIGHT } from '../weight/weight.constants'
import type { StationLine } from '../line/stationLine'
import type { Lies, Lying } from './lying'
import { KEYS, MOVES } from '../../flight/keys.constants'

/* What his hand goes to: a thing, his ship, the bare end of a rod, a box that wants a cell, a line somebody left, or work at the yard. */
type Goal = Load | 'line' | 'ship' | 'rod' | 'socket' | Job

interface With {
  walker: Walker
  lying: Lying
  carry: Carry
  line: StationLine
  relay: Relay | null
  yard: Yard | null
  faults: Faults | null
  input: Input
  /* An act the hints show was done. */
  did(act: 'take' | 'set' | 'weld' | 'aboard'): void
  /* He is back in her. */
  done(): void
}

const near = (a: Spot, b: Spot, r: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) < r

/* What his hands do out there, at once where he is, or once he has gone to where he pointed. */
export class Errands {
  /* What he goes to do. */
  goal: Goal | null = null
  private readonly passed = new Passed(MOVES)

  constructor(private readonly at: With, private readonly plan: Plan) {}

  /* What his hand can reach now: a thing that lies there, or his ship. */
  get reach(): Goal | null {
    const job = this.at.yard?.near(this.at.walker.middle)?.job
    /* A gap is for the torch, not for the hand. */
    return (this.there('socket') ? 'socket' : null) ?? this.at.lying.near(this.at.walker.middle, ARM.reach)?.load ?? (this.there('line') ? 'line' : null) ?? (job === 'gap' ? null : job) ?? (this.byRod ? 'rod' : this.byShip ? 'ship' : null)
  }

  /* He has the tip with him, and the place it belongs to is empty and near. */
  private get byRod(): boolean {
    const to = this.wants
    return to !== null && near(to, this.at.walker.middle, SETS.reach)
  }

  /* A box that wants the cell he has with him, so near a place. */
  hungry(at: Spot, r?: number): Fault | null {
    return this.at.carry.has('cell') ? (this.at.faults?.cells.hungry(at, r) ?? null) : null
  }

  get wants(): Spot | null {
    return this.at.carry.has('tip') ? (this.at.relay?.wants ?? null) : null
  }

  /* He was sent to his ship, and does not get there by himself. */
  get homeward(): boolean {
    return this.goal === 'ship' && !this.at.walker.bound
  }

  /* On to her, from where he was set down. */
  onward(): void {
    if (this.goal === 'ship') {
      this.toShip()
    }
  }

  private toShip(): void {
    const { dock } = this.plan
    this.at.walker.go(dock.out - 6, dock.sole)
  }

  private get byShip(): boolean {
    const { dock } = this.plan
    const m = this.at.walker.middle
    return Math.abs(m.x - dock.x) < ARM.ship + 14 && Math.abs(m.y - dock.y) < 60 && this.at.walker.body.mode !== 'lost'
  }

  /* His arm reaches that thing itself, whatever else lies nearer to him. */
  there(what: Goal): boolean {
    if (isJob(what)) {
      return this.at.yard?.there(what, this.at.walker.middle) === true
    }
    if (what === 'socket') {
      return this.hungry(this.at.walker.middle) !== null
    }
    if (what === 'line') {
      return this.at.line.find.near(this.at.walker.middle, ARM.reach)
    }
    return what === 'ship' ? this.byShip : what === 'rod' ? this.byRod : this.at.lying.all.some((k) => k.load === what && near(k, this.at.walker.middle, ARM.reach))
  }

  /* `asked`: what the keys ask of him now, which may be to go another way; `clicked`: a place that was pointed at just now. */
  step(asked: Asked, clicked: Spot | null): void {
    const { input, walker } = this.at
    if (this.passed.only(input) && this.goal !== null && (walker.bound || walker.body.mode === 'air')) {
      Object.assign(asked, still())
    }
    if (asked.side !== 0 || asked.spring || asked.drawn !== null) {
      this.goal = null
    }
    if (clicked !== null) {
      this.point(clicked)
    }
    const { reach } = this
    if (input.took(KEYS.hand[0]) && this.takes(reach)) {
      /* The keys that were down already call it off no more. */
      this.passed.take(input)
      Object.assign(asked, still())
    }
    if (this.goal !== null && this.there(this.goal)) {
      const what = this.goal
      this.goal = null
      this.at.walker.stop()
      if (what !== 'gap') {
        this.does(what)
      }
    }
    /* He stands under what he was sent for. */
    const { above } = this
    if (above !== null && above.load === this.goal && !walker.bound) {
      this.leapFor(above)
    }
  }

  /* What floats over his head, one leap away. */
  get above(): Lies | null {
    const { lying, walker: { middle: m, body, on } } = this.at
    return body.mode !== 'stand' ? null : lying.all.find((k) => Math.abs(k.x - m.x) < ARM.beside && k.y < m.y && m.y - k.y < ARM.over && !on.byMast(k.x, k.y)) ?? null
  }

  /* He goes free of the floor, as hard as it takes to come by it. */
  private leapFor({ load, x, y }: Lies): void {
    const { walker } = this.at
    this.goal = load
    walker.leap(risesTo(walker.middle, { x, y }, WEIGHT[walker.on.weightAt(x, y)]))
  }

  /* He goes up to what is over him; with nothing at all there for his hand he shakes his head: the key was heard. */
  private takes(reach: Goal | null): boolean {
    const { above, at: { walker } } = this
    if (reach !== null) {
      this.does(reach)
    } else if (above !== null) {
      this.leapFor(above)
      return true
    } else if (!walker.bound) {
      this.at.faults?.cells.asks(walker.middle)
      walker.refuse(walker.body.x + (walker.left ? -1 : 1))
    }
    return false
  }

  private point(at: Spot): void {
    if (this.hungry(at, ARM.beside) !== null) {
      this.goal = 'socket'
      this.walks(at)
      return
    }
    const thing = this.at.lying.all.find((k) => near(k, at, k.load === 'chart' ? 14 : 11))
    const work = thing === undefined ? (this.at.yard?.pointed(at) ?? null) : null
    if (work !== null) {
      this.goal = work.job
      this.at.walker.go(work.stand.x, work.stand.y)
      return
    }
    const { dock } = this.plan
    const ship = Math.abs(at.x - dock.x) < 24 && Math.abs(at.y - dock.y) < 46
    const { wants } = this
    const rod = wants !== null && near(wants, at, SETS.point)
    const left = this.at.line.find.near(at, ARM.beside)
    this.goal = thing?.load ?? (left ? 'line' : rod ? 'rod' : ship ? 'ship' : null)
    if (this.goal === 'line') {
      this.at.walker.go(this.at.line.find.bit.x, this.at.line.find.bit.y)
    } else if (this.goal === 'rod' && this.plan.calls !== undefined) {
      const { foot } = this.plan.calls
      this.at.walker.go(foot.x, foot.y)
    } else if (ship && thing === undefined) {
      this.toShip()
    } else {
      this.walks(at, thing !== undefined)
    }
  }

  /* To where he can stand by it, or right to the thing. */
  private walks(at: Spot, right = false): void {
    const { walker } = this.at
    const to = right ? at : standAt(walker.on, at.x, at.y, walker.inside)
    if (to === null) {
      walker.stop()
      walker.refuse(at.x)
    } else {
      walker.go(to.x, to.y)
    }
  }

  private feeds(): void {
    const { walker, carry, faults, did } = this.at
    const box = this.hungry(walker.middle)
    if (box !== null && carry.mend(box.at, 'cell')) {
      faults?.cells.feed(box)
      did('set')
    }
  }

  private does(what: Goal): void {
    const { wants, at: { did, done, carry } } = this
    if (isJob(what)) {
      this.lends(what)
      return
    }
    if (what === 'socket') {
      this.feeds()
      return
    }
    if (what === 'rod') {
      if (wants !== null) {
        carry.mend(wants)
      }
      return
    }
    if (what === 'ship') {
      if (!carry.set()) {
        this.at.walker.stop()
        did('aboard')
        done()
      }
      return
    }
    if (what === 'line') {
      this.at.line.takes()
      return
    }
    if (this.at.lying.take(what, this.at.walker.middle)) {
      did('take')
    }
  }

  /* A hand for the folk of the yard. */
  private lends(job: Job): void {
    if (this.at.yard?.does(job, this.at.walker) === true) {
      this.at.did(job === 'gap' ? 'weld' : job === 'seat' ? 'set' : 'take')
    }
  }
}
