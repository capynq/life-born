import type { RGB } from '../../base/math'
import type { Input } from '../../flight/input'
import { dyesOf } from '../look/yard/inks'
import type { ShipLook } from '../look/yard/ship'
import type { Plan, Spot } from '../plans/plan'
import { HULL, SHIP_BOX } from '../plans/yard.constants'
import { yardPlan } from '../plans/yard'
import { Faraway } from '../view/faraway'
import type { Walker } from '../walk/walker'
import { Crane } from './crane'
import { Folk, type Reach } from './folk'
import { changed, edgeOf, hullOf, openSeats, ORDER, ridgeAt, type Hull, type YardKept } from './growth'
import { SLEEPS, WORTH } from './growth.constants'
import { Leaving } from './leaving'
import { middleOf, Plates } from './plates'
import { PILE, PLATE, RIM, SEATS } from './yard.constants'
import { Weld } from './weld'
import { YardSheets } from './yardSheets'

/* What is known of the people whose yard it is: their first world by its slot, their colour, their sign, and when they reached the stars. */
export interface Makers { civ: number; slot: number; dye: RGB; sign: readonly string[]; risen: number }

/* What there is to do with one's hands: take a plate from the hook or from the stack, set it on its seat, weld it fast. */
export type Job = 'hook' | 'pile' | 'seat' | 'gap'
export interface Work extends Spot { job: Job }

const JOBS: ReadonlySet<string> = new Set<Job>(['hook', 'pile', 'seat', 'gap'])
export const isJob = (what: string): what is Job => JOBS.has(what)

const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

/* The yard of a living people: the ship that grows there, the folk at work on her, and what the pilot does among them. */
export class Yard {
  readonly plan: Plan
  readonly sheets: YardSheets
  readonly far: Faraway
  readonly plates = new Plates()
  readonly weld = new Weld()
  readonly crane: Crane
  readonly folk: Folk
  hull: Hull
  look: ShipLook
  leaving: Leaving | null = null
  t = 0
  /* The plate that has just been made fast, until it is painted with the rest. */
  fresh: number | null = null
  sun: Spot = { x: 0.4, y: -0.7 }
  private seenYear: number
  private walker: Walker | null = null
  /* The seat he was sent to. */
  private aimed: number | null = null
  /* The button went down on the gap and is held since: he goes there, and welds as soon as he can. */
  private pressed = false

  constructor(private readonly kept: YardKept, makers: Pick<Makers, 'dye' | 'sign'>, private readonly year: () => number, calm: boolean) {
    this.seenYear = year()
    this.hull = hullOf(kept, this.seenYear)
    this.look = { hull: this.hull, dyes: dyesOf(makers.dye), sign: makers.sign }
    this.plan = yardPlan(() => this.hull)
    this.sheets = new YardSheets(this.plan, () => this.look)
    this.far = new Faraway(this.sheets)
    this.crane = new Crane(this.edge)
    this.folk = new Folk(calm, this.reach, this.crane.hook)
  }

  *make(sun: Spot): Generator<void> {
    this.sun = sun
    yield* this.sheets.make(sun)
    yield* this.far.make()
  }

  /* Whoever goes about on it: what is hard under him changes with her. */
  bears(walker: Walker): void {
    this.walker = walker
  }

  get edge(): number {
    return edgeOf(this.hull)
  }

  private get reach(): Reach {
    return { edge: this.edge, tail: this.hull.bays === 0 ? -Infinity : HULL.x0 + this.hull.bays * HULL.rib + 4 }
  }

  /* So many milliseconds of painting: the ship that is to leave, and what has changed. */
  paints(ms: number): void {
    if (this.leaving !== null && !this.leaving.ready) {
      this.leaving.work(ms)
      return
    }
    if (this.sheets.due) {
      this.sheets.mend(ms, (tile) => this.far.renew(tile))
    } else {
      this.fresh = null
    }
  }

  /* `him`: where he is, if he is out there. */
  step(dt: number, him: Spot | null): void {
    this.t += dt
    if ((this.leaving === null || this.leaving.t === null) && Math.abs(this.year() - this.seenYear) > SLEEPS) {
      this.see()
    }
    this.crane.step(dt, this.edge)
    this.folk.step(dt, this.reach, this.crane.hook, him)
    this.leaves(dt)
  }

  private see(): void {
    this.seenYear = this.year()
    this.becomes(hullOf(this.kept, this.seenYear))
  }

  private becomes(next: Hull): void {
    const was = this.hull
    const at = changed(was, next)
    this.hull = next
    this.look = { ...this.look, hull: next }
    this.gone(was.ship !== next.ship)
    if (at !== null) {
      this.sheets.renew({ ...SHIP_BOX, left: at.x0 - 4, w: at.x1 - at.x0 + 8 })
      if (was.bays !== next.bays || was.ship !== next.ship || was.grown !== next.grown) {
        this.walker?.renew(at.x0, at.x1)
      }
    }
  }

  /* The years took his plate: its ship has left, or the folk have set another one there. A farewell made ready for her is worth nothing any more. */
  private gone(left: boolean): void {
    const { plates, hull } = this
    const seat = plates.rim?.seat ?? plates.going?.seat
    if (left || (seat !== undefined && hull.on.has(seat))) {
      plates.clear()
      this.aimed = null
    }
    if (left && this.leaving?.t === null) {
      this.leaving = null
    }
  }

  /* What he does with his hands on the plate and the flame. True while that has him, and he does not walk. */
  works(dt: number, input: Input, at: Spot, walker: Walker): boolean {
    const { plates, weld, folk } = this
    if (plates.step(dt, walker.on, walker.middle) && plates.rim !== null) {
      folk.cheer(plates.rim.middle, 90)
    }
    const { rim } = plates
    if (rim !== null && weld.busy && weld.flame === null && input.took('KeyE')) {
      weld.light(rim, walker, null)
    }
    const on = rim !== null && far(rim.nearest(at.x, at.y), at) < RIM.press
    this.pressed = on && (input.clicked || (this.pressed && input.held))
    if (rim !== null && this.pressed && weld.flame === null && (weld.busy || Weld.reaches(rim, walker))) {
      input.click()
      weld.light(rim, walker, at)
    }
    if (weld.busy) {
      input.click()
    }
    if (weld.step(dt, input, rim, walker, at) && rim !== null) {
      this.fast(rim.seat)
    }
    return weld.busy
  }

  /* It is hers now, and the folk set the next ones beside it. */
  private fast(seat: number): void {
    const { kept, plates, folk, hull } = this
    folk.cheer(middleOf(seat))
    plates.rim = null
    this.fresh = seat
    kept.own++
    kept.set.push(seat)
    const next = hullOf(kept, this.year())
    if (next.ship === hull.ship) {
      this.becomes(next)
      return
    }
    this.becomes(whole(hull.ship))
    this.leaving ??= this.farewell()
    this.leaving.t = 0
  }

  private farewell(): Leaving {
    return new Leaving(this.sheets, { ...this.look, hull: whole(this.hull.ship) }, this.sun)
  }

  private leaves(dt: number): void {
    const { leaving, plates, hull, sheets } = this
    if (leaving === null) {
      if (!plates.free && hull.grown + WORTH >= 1 && sheets.ready && !sheets.due) {
        this.leaving = this.farewell()
      }
      return
    }
    const held = !leaving.loose
    leaving.step(dt)
    if (held && leaving.loose) {
      sheets.become(leaving.bare)
      this.far.become(leaving.bareFar)
      this.hull = { ...hull, grown: 0, bays: 0, on: new Set() }
      this.walker?.renew(SHIP_BOX.left, SHIP_BOX.left + SHIP_BOX.w)
      this.folk.cheer({ x: HULL.x0, y: HULL.y }, 1e4)
    }
    if (leaving.over) {
      this.leaving = null
      this.see()
    }
  }

  /* Where he can lend a hand now. */
  get jobs(): readonly Work[] {
    const { plates, crane: { plate }, leaving } = this
    if (leaving !== null && leaving.t !== null) {
      return []
    }
    if (plates.rim !== null) {
      return [{ job: 'gap', ...plates.rim.middle }]
    }
    if (plates.towed !== null) {
      return this.seats.map((s) => ({ job: 'seat', ...middleOf(s) }))
    }
    return plates.free ? [...(plate === null ? [] : [{ job: 'hook' as const, ...plate }]), { job: 'pile', x: PILE.x, y: PILE.y - 8 }] : []
  }

  /* The open seats of a plate, those next to where they are at work first. */
  get seats(): readonly number[] {
    return openSeats(this.hull, SEATS.most)
  }

  /* The nearest thing to do for one who is there. */
  near(him: Spot, reach?: number): Work | null {
    const all = this.jobs.filter((k) => far(k, him) < (reach ?? (k.job === 'seat' || k.job === 'gap' ? PLATE.seat : PLATE.reach)))
    return all.sort((a, b) => far(a, him) - far(b, him))[0] ?? null
  }

  /* What he points at, and where he goes for it. */
  pointed(at: Spot): { job: Job; stand: Spot } | null {
    const k = this.jobs.find((q) => Math.abs(q.x - at.x) < PLATE.wide + 5 && Math.abs(q.y - at.y) < (q.job === 'pile' ? 16 : PLATE.high + 12))
    this.aimed = k?.job === 'seat' ? (this.seats.find((s) => far(middleOf(s), k) < 1) ?? null) : null
    return k === undefined ? null : { job: k.job, stand: k.job === 'pile' ? { x: k.x, y: PILE.y } : { x: k.x, y: ridgeAt(k.x) } }
  }

  /* He is where he was sent for it. */
  there(job: Job, him: Spot): boolean {
    return this.aimed !== null && job === 'seat' ? far(middleOf(this.aimed), him) < PLATE.seat : this.near(him)?.job === job
  }

  does(job: Job, walker: Walker): boolean {
    const { plates, crane } = this
    const k = this.near(walker.middle)
    if (k === null || k.job !== job) {
      return false
    }
    if (job === 'seat') {
      const s = this.aimed !== null && this.there(job, walker.middle) ? this.aimed : this.seats.find((q) => far(middleOf(q), k) < 1)
      this.aimed = null
      if (s !== undefined) {
        plates.set(s)
      }
    } else if (job === 'gap') {
      if (plates.rim !== null) {
        this.weld.light(plates.rim, walker, null)
      }
    } else {
      plates.take(k)
      if (job === 'hook') {
        crane.take()
      }
    }
    return true
  }
}

const whole = (ship: number): Hull => ({ ship, grown: 1, bays: HULL.bays, on: new Set(ORDER) })
