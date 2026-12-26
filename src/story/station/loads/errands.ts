import type { Input } from '../../flight/input'
import type { Plan, Spot } from '../plans/plan'
import type { Relay } from '../relay/relay'
import { SETS } from '../relay/relay.constants'
import { standAt } from '../walk/roads'
import type { Walker } from '../walk/walker'
import { isJob, type Job, type Yard } from '../yard/yard'
import type { Carry } from './carry'
import { ARM, type Load } from './carry.constants'
import type { Lies, Lying } from './lying'

/* What his hand goes to: a thing, his ship, the bare end of a rod, or work at the yard. */
type Goal = Load | 'ship' | 'rod' | Job

interface With {
  walker: Walker
  lying: Lying
  carry: Carry
  relay: Relay | null
  yard: Yard | null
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

  constructor(private readonly at: With, private readonly plan: Plan) {}

  /* What his hand can reach now: a thing that lies there, or his ship. */
  get reach(): Goal | null {
    return this.at.lying.near(this.at.walker.middle, ARM.reach)?.load ?? this.at.yard?.near(this.at.walker.middle)?.job ?? (this.byRod ? 'rod' : this.byShip ? 'ship' : null)
  }

  /* He has the tip with him, and the place it belongs to is empty and near. */
  private get byRod(): boolean {
    const to = this.wants
    return to !== null && near(to, this.at.walker.middle, SETS.reach)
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
    return what === 'ship' ? this.byShip : what === 'rod' ? this.byRod : this.at.lying.all.some((k) => k.load === what && near(k, this.at.walker.middle, ARM.reach))
  }

  /* `moved`: he goes another way by himself; `clicked`: a place that was pointed at just now. */
  step(moved: boolean, clicked: Spot | null): void {
    const { input } = this.at
    if (moved) {
      this.goal = null
    }
    if (clicked !== null) {
      this.point(clicked)
    }
    const { reach } = this
    if (input.took('KeyE')) {
      this.takes(reach)
    }
    if (this.goal !== null && this.there(this.goal)) {
      const what = this.goal
      this.goal = null
      this.at.walker.stop()
      if (what !== 'gap') {
        this.does(what)
      }
    }
  }

  /* What floats over his head, one leap away. */
  get above(): Lies | null {
    const { lying, walker: { middle: m, body, on } } = this.at
    return body.mode !== 'stand' ? null : lying.all.find((k) => Math.abs(k.x - m.x) < ARM.beside && k.y < m.y && m.y - k.y < ARM.over && !on.byMast(k.x, k.y)) ?? null
  }

  /* He goes up to what is over him; with nothing at all there for his hand he shakes his head: the key was heard. */
  private takes(reach: Goal | null): void {
    const { above, at: { walker } } = this
    if (reach !== null) {
      this.does(reach)
    } else if (above !== null) {
      this.goal = above.load
      walker.go(above.x, above.y)
    } else if (!walker.bound) {
      walker.refuse(walker.body.x + (walker.left ? -1 : 1))
    }
  }

  private point(at: Spot): void {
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
    this.goal = thing?.load ?? (rod ? 'rod' : ship ? 'ship' : null)
    if (this.goal === 'rod' && this.plan.calls !== undefined) {
      const { foot } = this.plan.calls
      this.at.walker.go(foot.x, foot.y)
    } else if (ship && thing === undefined) {
      this.toShip()
    } else {
      const to = thing === undefined ? standAt(this.at.walker.on, at.x, at.y, this.at.walker.inside) : at
      if (to === null) {
        this.at.walker.stop()
        this.at.walker.refuse(at.x)
      } else {
        this.at.walker.go(to.x, to.y)
      }
    }
  }

  private does(what: Goal): void {
    const { wants, at: { did, done, carry } } = this
    if (isJob(what)) {
      this.lends(what)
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
    const thing = this.at.lying.all.find((k) => k.load === what)
    if (thing === undefined) {
      return
    }
    carry.take(what, thing.x, thing.y, 0)
    did('take')
  }

  /* A hand for the folk of the yard. */
  private lends(job: Job): void {
    if (this.at.yard?.does(job, this.at.walker) === true) {
      this.at.did(job === 'gap' ? 'weld' : job === 'seat' ? 'set' : 'take')
    }
  }
}
