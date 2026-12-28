import type { Input } from '../../flight/input'
import { dyesOf } from '../look/yard/inks'
import type { Flaming } from '../loads/byHand'
import type { Plan, Spot } from '../plans/plan'
import { SHIP_BOX, SLIP } from '../plans/yard.constants'
import { yardPlan } from '../plans/yard'
import type { Make, ShipLook } from '../ships/make'
import { inRow, type Asked, type Builders } from '../ships/row'
import { Faraway } from '../view/faraway'
import type { Walker } from '../walk/walker'
import { Crane } from './crane'
import { Folk, type Reach } from './folk'
import { changed, grownTo, hullOf, openSeats, type Hull, type YardKept } from './growth'
import { SLEEPS, WORTH } from './growth.constants'
import { far, isDeed, Jobs, type Job, type Work } from '../loads/jobs'
import { Leaving } from './leaving'
import { middleOf, Plates } from './plates'
import { PLATE, RIM, SEATS } from './yard.constants'
import { Clamp } from '../lock/clamp'
import { Home } from '../within/home'
import { Weld } from './weld'
import { YardSheets } from './yardSheets'
import { KEYS } from '../../flight/keys.constants'

/* What is known of the people whose yard it is: their first world by its slot, when they reached the stars, how they build, and what one asked to see of it. */
export interface Makers { civ: number; slot: number; risen: number; by: Builders; asked?: Asked }

/* Has the ship of a yard drawn that is about to be made. */
export const foresee = (kept: YardKept, { by, asked }: Makers, year: number): Hull => hullOf(kept, year, (ship) => inRow(by, ship, asked))

/* The yard of a living people: the ship that grows there, the folk at work on her, and what the pilot does among them. */
export class Yard {
  readonly plan: Plan
  readonly work = new Jobs(this)
  readonly sheets: YardSheets
  readonly far: Faraway
  readonly plates: Plates
  /* How they build the ship that lies there. */
  how: Make
  readonly weld = new Weld()
  readonly crane: Crane
  readonly folk: Folk
  /* Its rooms, and the arms that hold her. */
  readonly home: Home
  readonly clamp: Clamp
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
  private made: { ship: number; how: Make } | null = null

  constructor(private readonly kept: YardKept, private readonly makers: Pick<Makers, 'by' | 'asked'>, private readonly year: () => number, calm: boolean) {
    this.clamp = new Clamp(calm)
    this.seenYear = year()
    this.hull = hullOf(kept, this.seenYear, this.makeOf)
    this.how = this.makeOf(this.hull.ship)
    this.plates = new Plates(() => this.how)
    this.look = { make: this.how, hull: this.hull, dyes: dyesOf(makers.by.dye), sign: makers.by.sign }
    this.home = new Home(calm, { dyes: this.look.dyes, salt: kept.civ, kept: kept.home, saves: (k) => { kept.home = k } })
    this.plan = yardPlan(() => this.how, () => this.hull, this.home)
    this.sheets = new YardSheets(this.plan, () => this.look)
    this.far = new Faraway(this.sheets)
    const ridge = (x: number): number => this.how.ridge(x)
    this.crane = new Crane(ridge, this.edge)
    this.folk = new Folk(ridge, calm, this.reach, this.crane.hook)
  }

  /* The ship of this number in their row; the last one is remembered. */
  private readonly makeOf = (ship: number): Make => {
    if (this.made?.ship !== ship) {
      this.made = { ship, how: inRow(this.makers.by, ship, this.makers.asked) }
    }
    return this.made.how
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
    return this.how.edge(this.hull)
  }

  private get reach(): Reach {
    return { edge: this.edge, tail: this.hull.bays === 0 ? -Infinity : this.how.tail(this.hull.bays) + 4 }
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
    this.clamp.step(dt)
    const other = this.home.step(dt, him, this.walker?.left, !this.weld.busy && (this.leaving === null || this.leaving.t === null))
    if (other !== null) {
      this.walker?.renew(other.x0, other.x1)
    }
    if (this.walker !== null) {
      this.home.breach.wind.drags(dt, this.walker)
    }
  }

  private see(): void {
    this.seenYear = this.year()
    this.becomes(hullOf(this.kept, this.seenYear, this.makeOf))
  }

  private becomes(next: Hull): void {
    const was = this.hull
    const other = was.ship !== next.ship
    const at = changed(this.how, was, next)
    this.hull = next
    this.how = other ? this.makeOf(next.ship) : this.how
    this.look = { ...this.look, make: this.how, hull: next }
    this.gone(other)
    if (at !== null) {
      this.sheets.renew({ ...SHIP_BOX, left: at.x0 - 4, w: at.x1 - at.x0 + 8, h: other ? SLIP.down - SHIP_BOX.top : SHIP_BOX.h })
      if (was.bays !== next.bays || other || was.grown !== next.grown) {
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

  /* Whether the key lights the flame here. `saved`: he drifts away, and his line may still bring him back. */
  flames(walker: Walker, saved: boolean): boolean {
    const { weld, plates: { rim } } = this
    return this.home.holds || this.home.burns(walker.middle) || (rim !== null && (weld.busy || (!saved && Weld.reaches(rim, walker))))
  }

  /* What he does with his hands on the plate and the flame; `hand` is the button on the open gap. True while that has him, and he does not walk. */
  works(dt: number, input: Input, at: Spot, { walker, saved, hand }: { walker: Walker; saved: boolean; hand?: Flaming }): boolean {
    if (this.home.lives) {
      return this.home.works(dt, input, walker.middle, { at, left: walker.left, hand })
    }
    const { plates, weld, folk } = this
    if (plates.step(dt, walker.on, walker.middle) && plates.rim !== null) {
      folk.cheer(plates.rim.middle, 90)
    }
    const { rim } = plates
    if (rim !== null && weld.flame === null && this.flames(walker, saved) && input.took(KEYS.tool[0])) {
      weld.light(rim, walker, null)
    }
    const on = rim !== null && far(rim.nearest(at.x, at.y), at) < RIM.press
    this.pressed = hand?.pressed === true || (on && (input.clicked || (this.pressed && input.held)))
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
    const { kept, plates, folk, hull, how } = this
    folk.cheer(middleOf(how, seat))
    plates.rim = null
    this.fresh = seat
    kept.own++
    kept.set.push(seat)
    const next = hullOf(kept, this.year(), this.makeOf)
    if (next.ship === hull.ship) {
      this.becomes(next)
      return
    }
    this.becomes(grownTo(how, hull.ship, 1))
    this.leaving ??= this.farewell()
    this.leaving.t = 0
  }

  private farewell(): Leaving {
    return new Leaving(this.sheets, { ...this.look, hull: grownTo(this.how, this.hull.ship, 1) }, this.sun)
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
      this.folk.cheer({ x: this.how.x0, y: this.how.mid }, 1e4)
    }
    if (leaving.over) {
      this.leaving = null
      this.see()
    }
  }

  /* Where he can lend a hand now. */
  get jobs(): readonly Work[] {
    return this.work.all
  }

  /* The open seats of a plate, those next to where they are at work first. */
  get seats(): readonly number[] {
    return openSeats(this.how, this.hull, SEATS.most)
  }

  /* The nearest thing to do for one who is there; `only`: of this kind, whatever else is nearer. */
  near(him: Spot, reach?: number, only?: Job): Work | null {
    return this.work.near(him, { left: this.walker?.left, reach, only })
  }

  /* What he points at, and where he goes for it. */
  pointed(at: Spot): { job: Job; stand: Spot } | null {
    const k = this.work.over(at)
    this.aimed = k?.job === 'seat' ? this.work.seatAt(k) : null
    return k === undefined ? null : { job: k.job, stand: this.work.stand(k) }
  }

  /* He is where he was sent for it. */
  there(job: Job, him: Spot): boolean {
    return this.aimed !== null && job === 'seat' ? far(middleOf(this.how, this.aimed), him) < PLATE.seat : this.near(him, undefined, job) !== null
  }

  /* `by`: the place of it he took hold of, else what is nearest to him. */
  does(job: Job, walker: Walker, by?: Spot): boolean {
    const { plates, crane } = this
    const k = by === undefined ? this.near(walker.middle, undefined, job) : this.work.that(job, by)
    if (k === null || k.job !== job) {
      return false
    }
    if (isDeed(job)) {
      return this.home.deeds.does({ ...k, job }, walker.middle)
    }
    if (job === 'seat') {
      const s = this.aimed !== null && this.there(job, walker.middle) ? this.aimed : this.work.seatAt(k)
      this.aimed = null
      if (s !== null) {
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
