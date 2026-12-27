import { Draws } from '../../../render/closer/draws'
import { clamp, hash, TAU } from '../../base/math'
import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart, offBy, ringSearch } from '../../village/lay/lie'
import type { Kind } from '../body/kind'
import { Beast, wayTo } from './beast'
import { isOff, isOpen, isPasture, stands, steps, wayRound, type Land } from './footing'
import { dreadOf, nerveOf, trustOf, type Threat } from './fright'
import { FOOTING, FRIGHT, HABITS, HERD, ODDS, SPELLS, USED, WARY, WINS } from './herd.constants'
import { halts } from './moved'
import { corner, leads, type Trail, type Trails } from './trail'
import { asideOf, beside, escape, gathers, leadOf, letGo, saves, shoreTo } from './ways'

const GOLDEN = 2.399963

/* What it is frightened of, and for how long it runs from it yet. */
interface Flight {
  from: Cell
  him: boolean
  s: number
}

interface Worst {
  threat: Threat
  dread: number
}

/* The spot by which it was found first, and which of the herds there it is. */
interface Born {
  readonly spot: number
  readonly which: number
}

/* A herd: it grazes about its home, goes to drink, minds what comes near, runs as one and comes back. */
export class Herd {
  readonly spot: number
  readonly which: number
  readonly beasts: Beast[]
  /* Those that are dead, where they fell. */
  readonly lost: Beast[] = []
  private mourns = 0
  /* The one he rides: the others go with it. */
  leader: Beast | null = null
  readonly draws: Draws
  private readonly nature: number
  /* How used it is to one who stands still and does it no harm, 0 to 1. */
  used = 0
  /* Where it is or goes now; `drinks`: that is water. */
  place: Cell
  drinks = false
  flight: Flight | null = null
  /* Seconds it stays at its place, and seconds it stays away after a fright. */
  private stays: number
  away = 0
  /* The way all of them go to a place no straight line leads to, and the place it is asked for. */
  road: Trail | null = null
  next: { place: Cell; drinks: boolean } | null = null
  /* Its true home, while that is not on this ground. */
  root: Cell | null = null
  /* Where its fruit grows, by number. */
  readonly fruit = new Map<number, Cell | null>()

  constructor(readonly kind: Kind, public home: Cell, seed: number, many: number, young: number, land: Land, from: Born = { spot: 0, which: 0 }) {
    this.spot = from.spot
    this.which = from.which
    this.draws = new Draws(Math.floor(hash(seed, 221) * 4294967296))
    this.nature = nerveOf(kind)
    this.place = home
    this.stays = this.draws.within(HERD.stays)
    this.beasts = []
    for (let id = 0; id < many; id++) {
      const mother = id < many - young ? null : this.beasts[(id - many + young) % (many - young)]
      this.beasts.push(new Beast(kind, id, mother === null ? this.lawn(id, land) : beside(mother, land), mother, seed * 64 + id))
    }
  }

  /* Its own place among the others. */
  private slot(id: number, share = 1): Cell {
    const far = share * HERD.wide * Math.sqrt(id) * (0.85 + hash(this.kind.seed + id, 222) * 0.3) * (this.drinks ? 0.6 : 1)
    const a = id * GOLDEN + hash(this.kind.seed, 223) * TAU
    return offBy(this.place, Math.cos(a) * far, Math.sin(a) * far)
  }

  /* The same, nearer to the middle where its own is under a tree or in the water. */
  private lawn(id: number, land: Land): Cell {
    const share = this.drinks ? 1 : HERD.closer.find((k) => isPasture(land, this.slot(id, k)) && isOpen(land, this.place, this.slot(id, k)))
    return this.slot(id, share ?? 0)
  }

  get runs(): boolean {
    return this.flight !== null
  }

  /* From how far it minds a thing now, beside a common beast. */
  get nerve(): number {
    return this.nature * (1 - Math.max(this.used, trustOf(this.beasts)) * USED.most) * (1 + this.mourns * WINS.lost)
  }

  /* Something did it good. */
  calms(much: number): void {
    this.flight = null
    this.used = clamp(this.used + much)
  }

  get all(): Beast[] {
    return [...this.beasts, ...this.lost]
  }

  /* One is dead: it lies there, unless that was long ago, and the others mind everything more. */
  loses(who: Beast, long = false): void {
    who.dead = who.down = true
    who.led = null
    who.speed = 0
    this.beasts.splice(this.beasts.indexOf(who), 1)
    this.mourns++
    if (!long) {
      this.lost.push(who)
    }
  }

  /* Something frightens it, wherever it is; `him`: he does, by how he comes. */
  scare(from: Cell, s: number = FRIGHT.lasts, him = false): void {
    if (this.flight === null) {
      const { beasts } = this
      const first = Math.min(...beasts.map((k) => apart(k, from)))
      beasts.forEach((k) => {
        k.starts = Math.min(FRIGHT.starts * 2, (apart(k, from) - first) * 0.008) + k.draws.next() * FRIGHT.starts
      })
    }
    this.used = 0
    this.flight = { from: { col: from.col, row: from.row }, him, s: Math.max(s, this.flight?.s ?? 0) }
  }

  step(dt: number, land: Land, threats: readonly Threat[], trails: Trails): void {
    if (this.beasts.length === 0) {
      return
    }
    const worst = this.minds(threats)
    this.used = clamp(this.used + (worst === null || worst.threat.speed > USED.still ? -USED.fades : USED.grows) * dt)
    if (this.flight === null) {
      this.sets(land, trails)
      this.roams(dt, land, threats, trails)
    } else {
      this.fled(dt, land, worst)
    }
    for (const who of this.beasts) {
      this.lives(dt, who, land, worst, trails)
    }
  }

  /* What weighs most on any of them; what is too near sends all of them off. */
  private minds(threats: readonly Threat[]): Worst | null {
    let worst: Worst | null = null
    for (const threat of threats) {
      const dread = Math.max(...this.beasts.map((k) => dreadOf(threat, k, this.nerve)))
      if (dread > (worst?.dread ?? 0)) {
        worst = { threat, dread }
      }
    }
    if (worst !== null && worst.dread >= 1) {
      this.scare(worst.threat.at, FRIGHT.lasts, worst.threat.him === true || worst.threat.foe === true)
    }
    return worst !== null && worst.dread * WARY.sees >= WARY.flees ? worst : null
  }

  private fled(dt: number, land: Land, worst: Worst | null): void {
    const { flight } = this
    if (flight === null) {
      return
    }
    flight.s -= dt
    const far = Math.min(...this.beasts.map((k) => apart(k, flight.from)))
    if (flight.s < -FRIGHT.most || (flight.s <= 0 && (worst === null || worst.dread < 1 / FRIGHT.safe) && far > WARY.flees * this.nerve)) {
      this.flight = null
      this.away = this.draws.within(FRIGHT.away)
      this.place = this.about(land)
      this.drinks = false
      for (const k of this.beasts) {
        k.begin('watch', k.draws.within(SPELLS.watch))
        k.heeds = flight.from
        k.sets(null)
      }
    }
  }

  /* The nearest place to graze at from where they are. */
  about(land: Land): Cell {
    const lead = leadOf(this.beasts, this.middle())
    return ringSearch(lead, 8, HERD.water, (c) => isPasture(land, c)) ?? { col: lead.col, row: lead.row }
  }

  /* The place it lived at is gone, or it cannot get back there: it lives where it is now. */
  settles(land: Land): void {
    this.home = this.place = this.about(land)
    this.drinks = false
    this.root = this.next = this.road = null
  }

  /* Where they are, all together. */
  middle(): Cell {
    const { beasts } = this
    if (beasts.length === 0) {
      return this.home
    }
    return { col: beasts.reduce((a, k) => a + k.col, 0) / beasts.length, row: beasts.reduce((a, k) => a + k.row, 0) / beasts.length }
  }

  /* From time to time it moves on: over its pasture, or to the water and back. After a fright it comes home when all is quiet there. */
  private roams(dt: number, land: Land, threats: readonly Threat[], trails: Trails): void {
    if (this.leader !== null) {
      if (this.next === null && apart(this.place, this.leader) > HERD.trek) {
        this.goes({ col: this.leader.col, row: this.leader.row }, false, trails)
      }
      return
    }
    if (this.away > 0) {
      this.away -= dt
      if (this.away <= 0 && threats.some((k) => apart(k.at, this.home) < WARY.flees * WARY.home * this.nerve)) {
        this.away = this.draws.within(SPELLS.numb)
      } else if (this.away <= 0) {
        this.goes(this.home, false, trails)
      }
      return
    }
    this.stays -= dt
    if (this.stays > 0) {
      return
    }
    const { draws, home } = this
    const wet = !this.drinks && draws.next() < HERD.drinks ? ringSearch(home, 9, HERD.water, (c) => land.here.wet(c.col, c.row) === WET.shallow && stands(land, c)) : null
    if (wet !== null) {
      this.goes(wet, true, trails)
      return
    }
    const far = draws.within(HERD.roams)
    const a = draws.next() * TAU
    const at = offBy(home, Math.cos(a) * far, Math.sin(a) * far)
    this.goes(isPasture(land, at) ? at : home, false, trails)
  }

  /* It makes up its mind to go there, and looks for the way first where it cannot see one. */
  private goes(place: Cell, drinks: boolean, trails: Trails): void {
    const lead = leadOf(this.beasts, this.middle())
    this.stays = this.draws.within(HERD.stays) * (drinks ? 0.6 : 1)
    this.next = { place, drinks }
    this.road = trails.straight(lead, place) ? null : trails.ask(lead, place)
  }

  /* It sets out once it knows the way. To where none leads it does not go but home, and if none leads there, it has another home now. */
  private sets(land: Land, trails: Trails): void {
    const { next, road } = this
    if (next === null || (road !== null && road.corners === null)) {
      return
    }
    this.next = null
    if (road !== null && !leads(road)) {
      if (next.place === this.home) {
        this.settles(land)
      } else {
        this.goes(this.home, false, trails)
      }
      return
    }
    this.place = next.place
    this.drinks = next.drinks
    this.beasts.forEach((k) => trails.drops(k.trail))
    letGo(this.beasts)
  }

  /* The ground is made anew: no way it knew holds, and a place it was to go to may be gone. */
  renews(land: Land): void {
    halts(this)
    if (this.beasts.length === 0) {
      return
    }
    if (!isPasture(land, this.home)) {
      this.settles(land)
    } else if (!stands(land, this.place)) {
      this.place = this.home
      this.drinks = false
    }
  }

  private lives(dt: number, who: Beast, land: Land, worst: Worst | null, trails: Trails): void {
    if (isOff(land, who)) {
      return
    }
    if ((who.round.s -= dt) <= 0) {
      who.round.side = who.round.turn = 0
    }
    if (who.led !== null) {
      if (who.led.step(dt, land)) {
        return
      }
      who.led = null
      who.down = false
      who.sets(null)
      who.begin('look', who.draws.within(SPELLS.look))
    }
    const { walk, run } = HABITS[who.kind.plan]
    who.lasts -= dt
    who.thinks -= dt
    who.numb -= dt
    if (!stands(land, who)) {
      saves(dt, who, land, run)
      return
    }
    who.refuge = null
    const treks = apart(who, this.place) > HERD.trek
    const flees = this.flight !== null && !(who.tame && this.flight.him) && (who.starts -= dt) <= 0
    let pace = 0
    if (flees) {
      who.does = 'flee'
      trails.drops(who.trail)
      who.sets(null)
      who.heeds = null
      pace = run * (who.young ? 0.96 : 0.94 + (who.id % 4) * 0.03)
      if (who.thinks <= 0) {
        who.bears = wayRound(land, who, this.flight === null ? who.yaw : escape(who, this.flight.from, this.middle(), this.beasts), FOOTING.ahead * 2)
      }
    } else if (worst !== null && this.eyes(who, worst.threat, treks)) {
      pace = worst.threat.foe === true ? gathers(who, this.middle(), land, walk) : 0
    } else {
      if (who.does === 'watch' && who.lasts > 0 && !treks) {
        who.aside()
      } else {
        who.heeds = treks && worst !== null ? worst.threat.at : null
        pace = this.minded(who, land, [walk, run], dt, trails)
      }
    }
    if (who.thinks <= 0) {
      who.thinks = FOOTING.thinks
    }
    const dry = who.does === 'drink' || who.does === 'graze'
    who.go(dt, pace, (at) => steps(land, who, at) && (!dry || land.here.wet(at.col, at.row) <= WET.shallow))
  }

  /* It lifts its head and looks at what comes; one that lies gets up. After a while it grazes on, unless that is very near; on a long way it goes on. */
  private eyes(who: Beast, threat: Threat, treks: boolean): boolean {
    const dread = dreadOf(threat, who, this.nerve)
    if (dread * WARY.sees < WARY.flees || ((treks || who.numb > 0) && dread < WARY.close)) {
      return false
    }
    who.heeds = threat.at
    if (who.does !== 'watch') {
      who.begin('watch', who.draws.within(SPELLS.watch))
    } else if (who.lasts <= 0) {
      who.numb = who.draws.within(SPELLS.numb)
    }
    return true
  }

  /* What it does of itself. Gives the pace it goes at. */
  private minded(who: Beast, land: Land, paces: readonly [number, number], dt: number, trails: Trails): number {
    if (who.goal !== null && who.does !== 'graze' && who.does !== 'drink') {
      return this.heads(who, who.goal, land, paces, dt, trails)
    }
    who.aside()
    if (who.lasts <= 0) {
      this.finds(who, land, trails)
    }
    return 0
  }

  /* On its way to where it wants to be, by the corners of the way it knows. */
  private heads(who: Beast, goal: Cell, land: Land, [walk, run]: readonly [number, number], dt: number, trails: Trails): number {
    const far = apart(who, goal)
    if (who.trail !== null && who.trail.corners === null) {
      who.aside()
      return 0
    }
    const at = corner(who, goal, dt, trails)
    if (at === null || far < 2.5 || who.lasts <= 0) {
      who.sets(null)
      who.begin(this.drinks && land.here.wet(who.col, who.row) > 0 ? 'drink' : 'graze', who.draws.within(this.drinks ? SPELLS.drink : SPELLS.graze))
      return 0
    }
    if (who.thinks <= 0) {
      who.bears = wayRound(land, who, asideOf(who, wayTo(who, at), this.beasts), Math.min(FOOTING.ahead, Math.max(2, apart(who, at))))
    }
    if (far > HERD.trek) {
      const ahead = apart(this.middle(), goal) - far
      return (this.leader === null ? walk * 1.7 : run) * clamp(1 - ahead / HERD.wide / 3, 0.45, 1.5)
    }
    return who.does === 'play' ? run * 0.55 : who.young && far > 16 ? run * 0.45 : walk * Math.min(1, 0.45 + far / 14)
  }

  /* When it is done with one thing it finds another. */
  private finds(who: Beast, land: Land, trails: Trails): void {
    const { draws, mother } = who
    const own = this.lawn(who.id, land)
    const home = mother === null ? own : offBy(mother, HERD.beside * Math.cos(who.id * 2 + mother.yaw), HERD.beside * Math.sin(who.id * 2 + mother.yaw))
    const strays = (!this.drinks && land.here.wet(who.col, who.row) > 0) || apart(who, home) > (mother === null ? HERD.wide * HERD.room : HERD.beside * 1.9)
    const k = draws.next()
    if (strays) {
      this.sends(who, this.drinks && mother === null ? shoreTo(who, land, home) : home, trails)
    } else if (this.drinks) {
      who.begin(who.does === 'drink' ? 'look' : 'drink', draws.within(who.does === 'drink' ? SPELLS.look : SPELLS.drink))
    } else if (who.does === 'graze' && k < ODDS.look) {
      who.begin('look', draws.within(SPELLS.look))
    } else if (who.young && k > 1 - ODDS.play) {
      const a = draws.next() * TAU
      const at = offBy(who, Math.cos(a) * 20, Math.sin(a) * 20)
      who.sets(trails.straight(who, at) ? at : null)
      who.begin(who.goal === null ? 'look' : 'play', draws.within(SPELLS.play))
    } else if (k > 1 - ODDS.lie && this.beasts.filter((q) => q.does === 'lie').length < this.beasts.length / 2) {
      who.begin('lie', draws.within(SPELLS.lie))
    } else {
      const a = who.yaw + (draws.next() - 0.5) * 2.2
      const far = draws.within(SPELLS.step)
      const at = offBy(who, Math.cos(a) * far, Math.sin(a) * far)
      const good = isPasture(land, at) && trails.straight(who, at)
      this.sends(who, good ? at : home, trails)
    }
  }

  /* Straight there, by the way the herd went, or by one of its own. */
  private sends(who: Beast, goal: Cell, trails: Trails): void {
    const { road } = this
    const trail = trails.straight(who, goal) ? null : ((road === null ? null : trails.joins(who, road, goal)) ?? trails.ask(who, goal))
    who.sets(goal, trail)
    who.gets.tries = 0
    who.begin('walk', HERD.walks)
  }
}
