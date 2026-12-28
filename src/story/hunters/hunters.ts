import type { Beast } from '../beasts/herd/beast'
import type { Threat } from '../beasts/herd/fright'
import type { Beasts } from '../beasts/beasts'
import { Kept } from '../beasts/tools/kept'
import type { Danger } from '../danger/danger'
import type { Deeds } from '../deeds/deeds'
import { DEEDS } from '../deeds/deeds.constants'
import { Evening, type Comes } from '../evening/evening'
import type { Blow } from '../force/force'
import type { Gear } from '../gear/gear'
import type { Works } from '../hands/works'
import type { Cell } from '../land/here'
import type { Haul } from '../land/line/haul'
import type { Person } from '../village/folk/person'
import { apart } from '../village/lay/lie'
import type { Guests } from '../village/folk/day/day'
import { AsOne, joins } from '../suit/mask/asOne'
import { TURNS } from '../suit/mask/mask.constants'
import { BARS, FED, NIGHTS, PLUCK, PULLED, WATCH } from './hunters.constants'
import { Dens } from './dens'
import { kinOf } from './kin'
import { HunterAnswers } from './tools/answers'
import { Bait } from './tools/food'
import { haulOf } from './tools/rope'
import { caught } from './ways/caught'
import type { Bar, Field, Him, Hunt } from './ways/field'
import { goesWith, leavesPrints, rests } from './ways/home'
import type { Pack } from './ways/pack'
import { huntOf, waits } from './ways/plan'
import { Prowl } from './ways/prowl'
import { Stalk } from './ways/stalk'
import { Watch } from './ways/watch'

export interface HunterPorts {
  readonly works: Works
  readonly beasts: Beasts
  readonly danger: Danger
  readonly deeds: Deeds
  readonly gear?: Gear
  folk(): readonly Person[]
  year(): number
  /* The sun of this world burns. */
  sunny(): boolean
}

/* What goes on about them in this frame. */
export interface Round {
  readonly guests: Guests
  readonly asleep: boolean
  /* She has come down. */
  readonly there: boolean
}

const EMPTY: Field = { land: { here: null as never, ship: null, wreck: null }, him: null, bars: [], herds: [], homes: [], calm: true }

/* The hunters of a world, from the dusk that brings them out to the morning that sends them home. */
export class Hunters {
  readonly evening = new Evening()
  readonly watch: Watch
  readonly dens: Dens
  hunt: Hunt | null = null
  field: Field = EMPTY
  t = 0
  /* One has leapt past him, until the hints have taken it up. */
  dodged = false
  private world = 0
  private out = 0
  private thanked = 0
  private readonly kept: Kept
  private readonly bait: Bait

  constructor(private readonly ports: HunterPorts) {
    const { works: { bench, hands: { loose, answerers, flare } } } = ports
    this.kept = new Kept(bench)
    this.dens = new Dens(ports.beasts, bench.here, this.kept, () => bench.yard.things)
    this.watch = new Watch(bench)
    this.bait = new Bait(bench, loose, () => this.field, () => this.feeds())
    flare.dark = () => this.evening.hour === 'dusk' || this.evening.hour === 'night'
    answerers.add(new HunterAnswers(bench.here, () => this.beasts, loose, (who, much, blow) => this.struck(who, much, blow)))
  }

  get beasts(): readonly Beast[] {
    return this.pack?.beasts ?? []
  }

  get pack(): Pack | null {
    return this.dens.pack
  }

  /* On a ground of a world: they have one den there, or none. */
  arrive(world: number, spot: number, ship: Cell, comes: Omit<Comes, 'runs'>): void {
    this.leave()
    this.world = world
    this.dens.arrive(world, spot, ship, kinOf(world, Evening.soon !== null))
    this.evening.arrive(world, { ...comes, runs: this.dims })
  }

  /* She has flown on. */
  crossed(spot: number, by: Cell, ship: Cell): void {
    this.hunt = null
    this.watch.passes()
    this.dens.crossed(spot, by, ship)
  }

  /* The same ground made anew. */
  rebuilt(ship: Cell): void {
    this.hunt = null
    this.watch.passes()
    this.dens.rebuilt(ship)
  }

  leave(): void {
    this.hunt = null
    this.watch.clear()
    this.field = EMPTY
    this.out = this.thanked = 0
    this.dodged = false
    this.evening.leave()
    this.dens.leave()
  }

  /* They have had enough, or it is day. */
  private goesIn(pack: Pack, atOnce = false): void {
    this.hunt = null
    this.dens.sends(pack, atOnce)
  }

  private struck(who: Beast, much: number, { by }: Blow): void {
    const { pack, hunt, ports: { deeds, works: { bench: { yard: { key } } }, year } } = this
    if (pack === null) {
      return
    }
    if (who === pack.friend && by === 'pilot') {
      this.dens.forgets(pack)
    }
    pack.pluck -= much
    if (hunt instanceof AsOne && by === 'pilot') {
      hunt.strikes()
    }
    if (hunt instanceof Prowl && by === 'pilot' && key !== null && this.thanked !== this.evening.nights) {
      const { col, row } = hunt.home.hearth
      this.thanked = this.evening.nights
      deeds.add({ ground: key, col, row, what: 'saved', by, year: year(), size: DEEDS.saved })
    }
  }

  /* One has eaten what he gave: they are content for this night. However much it was, they know him no better before the next. */
  private feeds(): void {
    const { pack, hunt, evening: { nights } } = this
    if (pack !== null) {
      if (pack.ate !== nights) {
        pack.ate = nights
        this.dens.notes(pack, pack.fed + 1)
      }
      if (hunt instanceof AsOne) {
        hunt.feeds()
      } else {
        pack.pluck = 0
      }
      pack.rests = Math.max(pack.rests, NIGHTS.fed)
    }
  }

  /* What the herds see of them. */
  get threats(): Threat[] {
    return this.pack?.threats() ?? []
  }

  /* The line takes them as it takes any beast. */
  *hauls(): Generator<{ haul: Haul; worth: number }> {
    for (const who of this.beasts) {
      yield { haul: haulOf(who, () => this.field.land, () => this.pulled()), worth: PULLED.worth }
    }
  }

  private pulled(): void {
    if (this.pack !== null) {
      this.pack.pluck -= PLUCK.rope
    }
  }

  minds(dt: number, who: Person): boolean {
    return this.watch.minds(dt, who)
  }

  /* There is an evening here: someone lives here whom it concerns, the sun burns, and he has something that answers what comes with the dark. */
  private get dims(): boolean {
    const { pack, ports: { gear, works, sunny } } = this
    return this.dens.kin !== null && (pack !== null || works.homes.length > 0) && sunny() && (gear === undefined || gear.wears('glove') || gear.wears('line') || gear.wears('rod') || gear.suit.wears('mask'))
  }

  step(dt: number, round: Round): void {
    const { pack, evening, ports: { works, danger, folk, gear } } = this
    if (gear !== undefined) {
      gear.suit.den = pack?.den ?? null
    }
    const { dens } = this
    if (dens.kin === null || (pack === null && dens.parting === null && works.homes.length === 0 && evening.hour === 'day')) {
      return
    }
    this.t += dt
    const { pilot } = round.guests
    this.out = pilot === null ? 0 : this.out + dt
    evening.step(dt, { runs: round.there && this.dims, asleep: round.asleep })
    if (dens.parting !== null) {
      this.field = this.sees(round, true)
      dens.parts(dt, this.field, evening)
    }
    const alarm = danger.rock !== null || danger.fire.burning.length > 0
    this.watch.step(folk(), works.homes, { dark: evening.dark, prowls: this.hunt === null ? [] : this.beasts, alarm })
    if (pack === null) {
      return
    }
    this.field = this.sees(round, alarm)
    this.moods(pack, round)
    leavesPrints(dt, pack, this.field.land)
    if (evening.dark > 0.2 || pack.mood === 'den') {
      this.bait.step(dt, pack, (who) => this.hunt?.busy(who) !== true, evening.dark > 0.2 ? FED.night : FED.day)
    }
    if (this.hunt !== null) {
      this.driven(dt, pack)
      const { hunt } = this
      const goes = hunt?.step(dt, this.field, pack)
      this.dodged ||= hunt instanceof Stalk && hunt.missed
      if (goes === false) {
        this.ends(pack)
      }
    }
    pack.beasts.forEach((who, n) => this.lives(dt, who, n, pack))
  }

  /* What holds them off: her, every fire, and where he bears one. */
  private sees({ guests: { pilot, ship, aloft } }: Round, alarm: boolean): Field {
    const { ports: { beasts, danger, works: { homes, hands: { flame } } }, watch, out } = this
    const { ridden, herds, land, speed } = beasts
    const bars: Bar[] = [
      ...(aloft ? [] : [{ at: ship, r: BARS.ship }]),
      ...homes.map((k) => ({ at: k.hearth, r: BARS.hearth })),
      ...danger.fire.burning.map((k) => ({ at: k.hut, r: BARS.house })),
      ...watch.brands.map((at) => ({ at, r: BARS.brand })),
    ]
    const lit = flame !== null
    if (pilot !== null && lit) {
      bars.push({ at: pilot, r: BARS.torch })
    }
    const him: Him | null = pilot === null ? null : { at: this.ports.works.bench.pilot, speed, torch: lit, rides: ridden !== null, friend: herds.some((k) => k.beasts.some((q) => q.tame && !q.young && apart(q, pilot) < BARS.friend)) || this.follows(pilot), out }
    return { land, him, bars, herds, homes, calm: !alarm }
  }

  private follows(pilot: Cell): boolean {
    const friend = this.pack?.friend ?? null
    return friend !== null && apart(friend, pilot) < BARS.friend * 1.5
  }

  /* What the hour makes of them; they set out only once she is down. */
  private moods(pack: Pack, { asleep, guests: { aloft } }: Round): void {
    const { evening: { hour, dark, nights, s }, hunt } = this
    if (asleep || hour === 'day' || hour === 'dawn') {
      if (pack.mood === 'hunt' && !(hunt instanceof Stalk && hunt.leap !== null)) {
        this.goesIn(pack, asleep)
      }
      return
    }
    const early = aloft || dark < 0.55 || s < 1
    if (!early && joins(hunt, this.field, pack, nights)) {
      Object.assign(pack, { night: nights, pluck: PLUCK.all, mood: 'hunt' })
      this.hunt = new AsOne()
      return
    }
    if (early || pack.night === nights || waits(this.field, pack)) {
      return
    }
    pack.night = nights
    pack.pluck = PLUCK.all
    this.hunt = huntOf(this.field, pack, { world: this.world, nights }, { takes: () => this.takes(), kills: (herd, who) => {
      herd.loses(who)
      this.kept.died(herd, who)
    } })
    if (this.hunt !== null) {
      pack.mood = 'hunt'
    }
  }

  private takes(): void {
    const { pack, ports: { works: { hands } } } = this
    caught(hands)
    if (pack !== null) {
      pack.rests = Math.max(pack.rests, NIGHTS.caught)
    }
  }

  /* What wears them down without a blow: those who watch, and a hunt that comes to nothing. */
  private driven(dt: number, pack: Pack): void {
    const { watch: { brands }, hunt } = this
    if (brands.some((b) => pack.beasts.some((k) => apart(b, k) < WATCH.waves))) {
      pack.pluck -= dt * PLUCK.watch
    }
    if (pack.pluck <= 0 && !(hunt instanceof Stalk && hunt.leap?.phase === 'flies')) {
      if (hunt instanceof Stalk) {
        pack.rests = Math.max(pack.rests, NIGHTS.beaten)
      }
      this.ends(pack)
    }
  }

  private ends(pack: Pack): void {
    if (this.hunt instanceof AsOne && this.hunt.over && pack.pluck > 0) {
      pack.seen = this.evening.nights
      this.hunt = new Stalk(this.world * 3 + pack.seen, () => this.takes(), TURNS.comes)
      return
    }
    if (this.hunt instanceof Stalk) {
      pack.rests = Math.max(pack.rests, NIGHTS.caught)
    }
    this.goesIn(pack)
  }

  private lives(dt: number, who: Beast, n: number, pack: Pack): void {
    if ((who.round.s -= dt) <= 0) {
      who.round.side = who.round.turn = 0
    }
    if (who.led !== null) {
      who.goesLed(dt, this.field.land)
      return
    }
    if (who === pack.friend) {
      goesWith(dt, who, n, pack, this.field, { evening: this.evening, hunts: this.hunt !== null })
    } else if (pack.mood !== 'hunt') {
      rests(dt, who, n, pack, this.field, this.evening)
    }
  }

  /* The one that creeps up on him or is about to leap, for what the picture tells of it. */
  get near(): Beast | null {
    const { hunt } = this
    return hunt instanceof Stalk ? (hunt.leap?.phase === 'winds' ? hunt.leap.who : hunt.creeps) : null
  }

  /* How near to its leap one is that crouches, 0 to 1. */
  windsOf(who: Beast): number {
    const { hunt } = this
    if (hunt instanceof AsOne) {
      return this.beasts.includes(who) ? hunt.share : 0
    }
    return hunt instanceof Stalk && hunt.leap?.phase === 'winds' && hunt.leap.who === who ? hunt.leap.share : 0
  }
}
