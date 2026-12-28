import type { Input } from '../../flight/input'
import type { Habit } from '../../gear/habit'
import { Passed } from '../../base/passed'
import type { Fault } from '../faults/faultPlan'
import type { Faults } from '../faults/faults'
import type { Plan, Spot } from '../plans/plan'
import type { Keeper } from '../keeper/keeper'
import type { Way } from '../keeper/ways/ways'
import type { Relay } from '../relay/relay'
import { SOCKET } from '../faults/faults.constants'
import { WAITS } from '../lock/lock.constants'
import { SETS } from '../relay/relay.constants'
import { risesTo } from '../walk/leap'
import { standAt } from '../walk/roads'
import { still, type Asked, type Walker } from '../walk/walker'
import { byFlame, forTorch, isJob, SHOWS, type Handy, type Job } from './jobs'
import type { Yard } from '../yard/yard'
import type { Carry } from './carry'
import { ARM, type Load } from './carry.constants'
import { WEIGHT } from '../weight/weight.constants'
import type { Place } from '../../flight/point/paintPlaces'
import { PLACES } from '../../flight/point/pointer.constants'
import type { Under } from './byHand'
import type { StationLine } from '../line/stationLine'
import { hidesFirst } from './hidesFirst'
import type { Lies, Lying } from './lying'
import { KEYS, MOVES } from '../../flight/keys.constants'

/* What his hand goes to: a thing, his ship, the bare end of a rod, a box that wants a cell, a line somebody left, what he could get behind, or work at the yard. */
export type Goal = Load | 'line' | 'ship' | 'rod' | 'socket' | 'hide' | Way | Job

interface With {
  walker: Walker
  lying: Lying
  carry: Carry
  line: StationLine
  relay: Relay | null
  yard: Yard | null
  faults: Faults | null
  keeper: Keeper | null
  input: Input
  habit?: Habit
  /* An act the hints show was done. */
  did(act: Handy | 'aboard'): void
  /* He is back in her. */
  done(): void
}

/* So near a place the pointer is on what lies there, and on what is torn. */
const POINT = { chart: 14, thing: 11, torn: 15 } as const

const near = (a: Spot, b: Spot, r: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) < r

/* In the rooms of a yard nothing comes to fetch him: he walks out. */
const housed = (yard: Yard | null, walker: Walker): boolean => yard !== null && walker.inside

/* What his hands do out there, at once where he is, or once he has gone to where he pointed. */
export class Errands {
  /* What he goes to do. */
  goal: Goal | null = null
  /* How often he pressed the hand's key where only his flame has something to do: the key of that one answers. */
  flames = 0
  private readonly passed = new Passed(MOVES)

  constructor(private readonly at: With, private readonly plan: Plan) {}

  /* What his hand can reach now: a thing that lies there, or his ship. */
  get reach(): Goal | null {
    const job = this.at.yard?.near(this.at.walker.middle)?.job
    /* What the bad night has for it goes before all else. */
    if (job === 'slab' || job === 'haul') {
      return job
    }
    const { keeper, walker: { middle } } = this.at
    const thing = this.at.lying.near(middle, ARM.reach)
    const takes = (this.there('socket') ? 'socket' : null) ?? keeper?.ways?.near(middle, thing) ?? thing?.load ?? (this.there('line') ? 'line' : null)
    /* So does what he can get behind, when the old one could see him within a moment or nothing to take is nearer. */
    if (hidesFirst(this.at, takes, this.hungry(middle))) {
      return 'hide'
    }
    /* A gap is for the torch, not for the hand; and a bottle in it is put down when there is nothing else. */
    return takes ?? (job === undefined || byFlame(job) ? null : job) ?? (keeper?.ways?.bottle.his === true ? 'bottle' : null) ?? (this.byRod ? 'rod' : this.byShip ? 'ship' : null)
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
    return this.goal === 'ship' && !this.at.walker.bound && !housed(this.at.yard, this.at.walker)
  }

  /* On to her, from where he was set down. */
  onward(): void {
    if (this.goal === 'ship') {
      this.toShip()
    }
  }

  /* Out of a house he goes to its lock first, and on when that lets him. */
  private toShip(): void {
    const { plan: { dock }, at: { walker, yard } } = this
    const to = yard !== null && housed(yard, walker) && yard.home.lock.outer < 1 ? WAITS : { x: dock.out - 6, y: dock.sole }
    walker.go(to.x, to.y)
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
    if (what === 'hide') {
      return this.at.keeper?.near != null
    }
    if (what === 'bottle' || what === 'breaker') {
      return this.at.keeper?.ways?.there(what) === true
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
    if (this.goal === 'ship' && !walker.bound && housed(this.at.yard, walker) && this.at.yard?.home.lock.outer === 1) {
      this.toShip()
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
      if (!byFlame(what)) {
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

  /* He goes up to what is over him; with nothing at all there for his hand he shakes his head: the key was heard, and what only his flame can do has its own key hop. */
  private takes(reach: Goal | null): boolean {
    const { above, at: { walker, yard, faults } } = this
    if (reach !== null) {
      this.at.habit?.did('keys')
      this.does(reach)
    } else if (above !== null) {
      this.leapFor(above)
      return true
    } else if (!walker.bound) {
      if (forTorch(yard, faults, walker)) {
        this.flames++
      } else {
        faults?.cells.asks(walker.middle)
      }
      walker.refuse(walker.body.x + (walker.left ? -1 : 1))
    }
    return false
  }

  /* What lies under the pointer for his hands or his flame, and whether he reaches it from here; his ship only while he has something for her. */
  under(at: Spot): Under | null {
    const { line: { find }, carry, yard, faults, walker, keeper } = this.at
    const box = this.hungry(at, ARM.beside)
    if (box !== null) {
      return { what: 'socket', far: !near(box.at, walker.middle, SOCKET.reach), at: box.at }
    }
    const torn = faults?.tornAt(at, POINT.torn) ?? null
    if (torn !== null) {
      return { what: 'torn', far: faults?.torn(walker) !== torn, at: torn.at }
    }
    const thing = this.thingAt(at)
    if (thing !== undefined) {
      return { what: thing.load, far: !near(thing, walker.middle, ARM.reach), at: { x: thing.x, y: thing.y } }
    }
    const work = yard?.work.over(at)
    if (work !== undefined) {
      return { what: work.job, far: !yard?.work.reaches(work, walker), at: { x: work.x, y: work.y } }
    }
    if (find.near(at, ARM.beside)) {
      return { what: 'line', far: !this.there('line'), at: find.reel }
    }
    const { wants } = this
    if (wants !== null && near(wants, at, SETS.point)) {
      return { what: 'rod', far: !this.byRod, at: wants }
    }
    const way = keeper?.ways?.under(at) ?? null
    if (way !== null) {
      return { ...way, far: !this.there(way.what) }
    }
    const cover = keeper?.under(at) ?? null
    if (cover !== null) {
      return { what: 'hide', far: keeper?.near !== cover, at: { x: cover.x, y: at.y } }
    }
    return carry.hers && this.onShip(at) ? { what: 'ship', far: !this.byShip, at: this.plan.dock } : null
  }

  /* Where what he has with him belongs, as far as he is by it; the open seats of a plate are drawn of themselves. */
  get takers(): readonly Place[] {
    const { walker: { middle }, carry } = this.at
    const box = this.hungry(middle, SOCKET.near)
    const { wants, plan: { dock } } = this
    const out = [box?.at, this.at.yard?.work.ring(middle), wants !== null && near(wants, middle, SETS.near) ? wants : undefined, carry.hers && this.byShip ? { x: dock.x, y: dock.y, r: PLACES.her } : undefined]
    return out.filter((k) => k !== undefined)
  }

  private thingAt(at: Spot): Lies | undefined {
    return this.at.lying.all.find((k) => near(k, at, k.load === 'chart' ? POINT.chart : POINT.thing))
  }

  private onShip({ x, y }: Spot): boolean {
    const { dock } = this.plan
    return Math.abs(x - dock.x) < 24 && Math.abs(y - dock.y) < 46
  }

  private point(at: Spot): void {
    if (this.hungry(at, ARM.beside) !== null) {
      this.goal = 'socket'
      this.walks(at)
      return
    }
    const thing = this.thingAt(at)
    const work = thing === undefined ? (this.at.yard?.pointed(at) ?? null) : null
    if (work !== null) {
      this.goal = work.job
      this.at.walker.go(work.stand.x, work.stand.y)
      return
    }
    const ship = this.onShip(at)
    const { wants } = this
    const rod = wants !== null && near(wants, at, SETS.point)
    const left = this.at.line.find.near(at, ARM.beside)
    const way = this.at.keeper?.ways?.under(at) ?? null
    const cover = (this.at.keeper?.under(at) ?? null) !== null
    this.goal = thing?.load ?? (left ? 'line' : rod ? 'rod' : way !== null ? way.what : ship ? 'ship' : cover ? 'hide' : null)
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

  /* `by`: where he took hold of it, else what is nearest to him. */
  does(what: Goal, by?: Spot): void {
    const { wants, at: { did, done, carry } } = this
    if (isJob(what)) {
      this.lends(what, by)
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
    if (what === 'hide') {
      this.at.keeper?.hides()
      return
    }
    if (what === 'bottle' || what === 'breaker') {
      const puts = this.at.keeper?.ways?.bottle.his === true && what === 'bottle'
      this.at.keeper?.ways?.does(what)
      if (!puts) {
        did('take')
      }
      return
    }
    if (what === 'line') {
      this.at.line.takes()
      return
    }
    if (this.at.lying.take(what, by ?? this.at.walker.middle)) {
      did('take')
    }
  }

  /* A hand for the folk of the yard. A greeting is no gift. */
  private lends(job: Job, by?: Spot): void {
    if (this.at.yard?.does(job, this.at.walker, by) === true && job !== 'greet') {
      this.at.did(SHOWS[job])
    }
  }
}
