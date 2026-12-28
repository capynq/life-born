import { hash, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { DEEDS } from '../deeds/deeds.constants'
import type { Deeds } from '../deeds/deeds'
import { Fire } from '../fire/fire'
import { glowFire, standingFire } from '../fire/paintFire'
import { paintRain } from '../fire/paintRain'
import { Rain } from '../fire/rain'
import type { Blow } from '../force/force'
import { paintPushes } from '../glove/paintWaves'
import { seenAt } from '../hands/bench'
import type { Works } from '../hands/works'
import { moved } from '../land/edge/moved'
import type { Cell, Standing } from '../land/here'
import type { Person } from '../village/folk/person'
import { topOf } from '../village/folk/fires'
import { apart } from '../village/lay/lie'
import type { Hamlet } from '../village/village'
import { BLINK, COMES, JOLT, LEAN, RUN } from './danger.constants'
import { Dues } from './dues'
import { Minds } from './fear/minds'
import { chips, strike } from './impact'
import { leanOf, type Lean, type Sight } from './lean'
import { Regard } from './regard'
import { Rock } from './rock'
import { RockAnswers } from './rockAnswers'
import { Scars } from './scars'
import { singes } from '../suit/cloak/tear'
import { peeps } from '../suit/mask/peeps'
import { shutDoors } from './view/paintDoors'
import { Show } from './view/show'

export interface DangerPorts {
  works: Works
  deeds: Deeds
  calm: boolean
  year(): number
  folk(): readonly Person[]
}

/* A burning rock now and then over a village he knows, and what it leaves behind. */
export class Danger {
  rock: Rock | null = null
  shake = 0
  readonly fire: Fire
  readonly scars: Scars
  readonly rain: Rain
  readonly regard: Regard
  readonly dues: Dues
  private readonly mind: Minds
  private readonly show: Show
  /* The village it falls on. */
  home: Hamlet | null = null
  t = 0
  private blink = 0
  /* Where it came down last and how long ago. */
  fell: { at: Cell; ago: number } | null = null
  /* Where the picture leans to, and for how long after there is nothing more to see. */
  private leans: { to: Lean; s: number } | null = null

  constructor(private readonly ports: DangerPorts) {
    const { works: { bench, hands: { answerers } }, deeds, year, calm } = ports
    this.fire = new Fire(bench, deeds, answerers, year)
    this.rain = new Rain(bench, answerers, year)
    this.regard = new Regard(bench, deeds, year)
    this.dues = new Dues(bench, deeds, year)
    this.mind = new Minds(bench, answerers, this.fire, this.regard)
    this.scars = new Scars(bench, deeds)
    this.show = new Show(bench, calm)
    answerers.add(new RockAnswers(bench, () => this.rock, (rock, to, ripe, blow) => this.struck(rock, to, ripe, blow)))
    answerers.add(this.fire)
  }

  private get bench(): Works['bench'] {
    return this.ports.works.bench
  }

  /* On a ground she comes to. The first time at a village none falls. */
  arrive(): void {
    this.leave()
    this.scars.arrive()
    this.fire.arrive()
    this.dues.arrive()
  }

  /* Before she goes over to a ground that lies `by` from this one: what comes down beyond its end does so now. */
  parts(by: Cell): void {
    const { rock, bench: { here: { ground } } } = this
    this.dues.parts()
    if (rock !== null && ground !== null) {
      const { col, row } = moved(rock.to, by)
      if (col < 0 || row < 0 || col >= ground.w || row >= ground.h) {
        this.down(rock)
      }
    }
  }

  /* She has gone over: all that burns and falls goes on. */
  carry(by: Cell): void {
    const same = (home: Hamlet | null): Hamlet | null => (home === null ? null : (this.bench.here.ground?.hamlets.find((k) => apart(k.hearth, moved(home.hearth, by)) < 1) ?? null))
    this.home = same(this.home)
    this.fell = this.fell === null ? null : { ...this.fell, at: moved(this.fell.at, by) }
    this.leans = null
    this.rock?.carry(by)
    this.scars.arrive()
    this.fire.carry(by)
    this.rain.carry(same(this.rain.home))
    this.regard.carry(same(this.regard.home))
    this.show.carry(this.rock, by)
    this.dues.arrive()
  }

  /* The same ground made anew: while he slept nothing burns on, else the same houses do, here and far off. */
  rebuilt(): void {
    this.scars.leave()
    this.scars.arrive()
    if (this.fire.away.slept) {
      this.fire.arrive()
    } else {
      this.fire.carry({ col: 0, row: 0 })
    }
    this.regard.clear()
    this.mind.clear()
    this.rain.clear()
  }

  leave(): void {
    this.rock = null
    this.home = null
    this.dues.leave()
    this.fell = null
    this.blink = 0
    this.shake = 0
    this.leans = null
    this.scars.leave()
    this.fire.leave()
    this.rain.clear()
    this.regard.clear()
    this.mind.clear()
    this.show.clear()
  }

  /* One comes down on a house of this village now: not on the nearest, so that he has to run. */
  call(home: Hamlet | undefined = this.bench.here.ground?.hamlets[0]): void {
    const { here, pilot } = this.bench
    if (home === undefined || home.huts.length === 0 || here.ground === null) {
      return
    }
    const off = (k: Cell): number => Math.abs(apart(k, pilot) - RUN)
    const { col, row } = home.huts.reduce((best, k) => (off(k) < off(best) ? k : best))
    const wide = COMES.slant * COMES.high + 40
    const side = col < wide ? 1 : col > here.ground.w - wide ? -1 : hash(home.seed, 3) < 0.5 ? -1 : 1
    this.home = home
    this.fell = null
    this.regard.glad = 0
    this.mind.fears.clear()
    this.rock = new Rock({ col, row }, side, here.height(col, row))
    this.show.begin(this.rock)
  }

  /* There is nothing else to do now. */
  get alarm(): boolean {
    return this.rock !== null || (this.fell !== null && this.fell.ago < 3) || this.regard.glad > 0
  }

  /* One came down on this visit. */
  get passed(): boolean {
    return this.fell !== null
  }

  /* What the picture leans to; null: to him alone. */
  get lean(): Lean | null {
    return this.leans?.to ?? null
  }

  /* Time holds its breath as the push strikes. */
  slowed(dt: number): number {
    this.rock?.pales(dt)
    if (this.blink <= 0) {
      return dt
    }
    this.blink -= dt
    return dt * BLINK.pace
  }

  private struck(rock: Rock, to: Cell, ripe: boolean, blow: Blow): void {
    chips(this.bench, rock, blow.dir, ripe ? 40 : 16)
    rock.push(to, ripe, blow.by)
    this.shake = Math.max(this.shake, JOLT.hit * (ripe ? 1 : 0.6))
    this.blink = this.ports.calm ? 0 : BLINK.s * (ripe ? 1 : 0.4)
  }

  step(dt: number, onFoot: boolean, sight: Sight = { half: { x: 360, y: 225 }, z: 1 }): void {
    const { rock } = this
    const { palm } = this.ports.works.hands
    this.t += dt
    this.fire.away.slept &&= !onFoot
    this.shake = Math.max(0, this.shake - dt * JOLT.calms)
    this.scars.step(dt)
    this.regard.step(dt, onFoot)
    this.mind.dread.step(onFoot)
    this.rain.step(dt, this.fire.burning)
    if (onFoot) {
      singes(dt, this.bench.pilot, this.fire.burning.map((k) => k.hut))
    }
    if (this.fell !== null) {
      this.fell.ago += dt
    }
    if (rock !== null) {
      this.falls(rock, dt * (palm.waves.some((w) => !w.struck && w.target.at === rock.to) ? BLINK.waits : 1))
      this.leansTo(onFoot, sight)
    } else if (onFoot) {
      const home = this.dues.step(dt)
      if (home !== null) {
        this.call(home)
      }
    }
    if (this.rock === null && this.leans !== null) {
      this.leans.s -= dt
      this.leans = this.leans.s > 0 && onFoot ? this.leans : null
    }
    this.show.step(dt, this.rock, palm)
  }

  private falls(rock: Rock, dt: number): void {
    const { here } = this.bench
    if (rock.age > 0.7 && this.home !== null) {
      this.mind.fears.choose(this.ports.folk(), this.home)
    }
    this.shake = Math.max(this.shake, JOLT.before * smooth(2.4, 0, rock.left) * (rock.flung ? 0.3 : 1))
    if (rock.step(dt, this.floorOf(rock), here.height(rock.to.col, rock.to.row))) {
      this.down(rock)
    }
  }

  private leansTo(onFoot: boolean, sight: Sight): void {
    const { pilot, here } = this.bench
    if (!onFoot) {
      this.leans = null
    } else if (this.rock !== null) {
      this.leans = { to: leanOf({ x: pilot.col, y: seenAt(here, pilot) }, this.rock, sight), s: LEAN.stays }
    }
  }

  /* A roof stops it before the ground does. */
  private floorOf({ to }: Rock): number {
    const over = this.fire.over(to)
    return over === null || this.fire.lost.has(over.hut) ? 0 : topOf(over.hut) * 0.6
  }

  private down(rock: Rock): void {
    const { bench, fire, home } = this
    const at = { col: rock.to.col, row: rock.to.row }
    const over = fire.over(at)
    this.rock = null
    this.shake = JOLT.down
    this.fell = { at, ago: 0 }
    const dry = bench.here.wet(at.col, at.row) === 0
    this.show.strike(at, dry)
    if (over !== null && dry) {
      fire.light(over.hut, over.home, rock.by)
    }
    if (strike(bench, this.ports.works.hands.answerers, at, rock.by) && over === null) {
      this.scars.add(at, rock.by, this.ports.year())
    }
    if (home !== null && rock.by === 'pilot' && over === null && (rock.flung || apart(at, home.hearth) > home.reach * 0.5)) {
      this.thank(home)
    }
  }

  /* He turned it from them: how they take it is read from the deed. */
  private thank({ hearth }: Hamlet): void {
    const { yard: { key } } = this.bench
    if (key !== null) {
      this.ports.deeds.add({ ground: key, ...hearth, what: 'saved', by: 'pilot', year: this.ports.year(), size: DEEDS.saved })
    }
  }

  /* Whether one of them has eyes for nothing else now. */
  minds(dt: number, who: Person): boolean {
    return this.mind.leads(dt, who, this)
  }

  /* On the ground, before anything that stands there. */
  under(p: Screen): void {
    this.scars.paint(p)
    this.show.under(p, this.rock, this.rock === null ? [] : [this.bench.pilot, ...this.ports.folk().filter((k) => !k.hidden)])
  }

  standing(p: Screen): Standing[] {
    const { bench: { here, pilot }, regard: { shut, home }, mind: { dread } } = this
    const barred = dread.home ?? (shut > 0 ? home : null)
    return [...standingFire(p, here, this.fire, this.t), ...this.scars.standing(p, this.t), ...(barred === null ? [] : [...shutDoors(p, here, barred), ...(dread.home === null ? [] : peeps(p, here, barred, pilot, this.t))])]
  }

  /* What shines by itself, whatever the hour. */
  over(p: Screen): void {
    paintRain(p, this.bench.here, this.rain, this.t)
    glowFire(p, this.bench.here, this.fire, this.t)
    this.scars.glow(p, this.t)
    this.show.over(p, this.rock, this.t)
    paintPushes(p, this.ports.works.hands.palm, this.bench)
  }
}
