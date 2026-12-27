import type { Screen } from '../base/screen'
import { mix, smooth } from '../base/math'
import { Soft } from '../base/soft'
import { Beasts } from '../beasts/beasts'
import { companyOf } from '../beasts/company'
import { Dealings } from '../beasts/dealings'
import { Danger } from '../danger/danger'
import { Currents } from '../rod/currents'
import { Hunters } from '../hunters/hunters'
import { lies } from '../rod/felled'
import { Ashore } from '../hurt/ashore'
import { Deeds } from '../deeds/deeds'
import { DEEDS } from '../deeds/deeds.constants'
import type { By } from '../force/force'
import type { Scene } from '../play/scene'
import { Aboard } from './aboard/aboard'
import { Afoot } from './afoot'
import { Descent } from './craft/descent'
import { Fire } from './craft/fire'
import { Crossing } from './edge/crossing'
import { hop } from './craft/hop'
import { Landfall } from './craft/landfall'
import { nearestEven } from './footing'
import { MIDDLE } from './ground/ground.constants'
import { Here, type Cell } from './here'
import { DOOR_S, FALL, FIRE, LADDER, LOST, LOW, SHIP } from './land.constants'
import { Lands } from './lands'
import type { Fall, LandPorts, News } from './ports'
import { Puffs } from './craft/puffs'
import { Shuttle, type Trim } from './craft/shuttle'
import { waterAt } from './pilot/scoop'
import { ABOARD, HOLDERS, LEAVES, NEARS, STILL, type Phase } from './craft/phases'
import { beside, leave, setDown, take } from './settle'
import { cellOn, hangOf } from './spot'
import { Spread } from './spread'
import { HandTable } from '../hands/table'
import { Works } from '../hands/works'
import type { Guests } from '../village/folk/day/day'
import { FolkAnswers } from '../village/meet/answers'
import { heardOf } from '../village/sight'
import { Villages } from '../village/villages'
import { pullOf } from '../leap/gravity'
import { Glass } from '../scan/glass'
import { noYard } from '../hands/yard/yard'
import { isFree, Lean } from '../river/answer/lean'
import { RiverAnswers } from '../river/answer/riverAnswers'
import { RiverBook } from '../river/keep/book'
import { RiverLog } from '../river/keep/log'
import { Shores } from '../river/folk/shores'
import { Rivers } from '../river/rivers'
import { Near } from './near/near'
import { NEAREST, UNFITTED } from './near/near.constants'
import { Camera } from './craft/camera'
import { Voyage } from './craft/voyage'
import { footSpots } from './view/ship/lander'
import { Picture } from './view/picture'
import { Tracks } from './view/tracks'
import { readWill, type Will } from './will'
import { KEYS } from '../flight/keys.constants'
import { THRIFT } from '../flight/ship.constants'
import { mendsFirst } from '../wish/firstMending'
import { Leave } from '../flight/leave'
import { NO_HAND, readHand, type Hand } from './aboard/steer/hand'
import { glanceAt } from './aboard/steer/glance'
import type { Lean as Leans } from '../danger/lean'
import { NearOmens } from './aboard/steer/nearOmens'

export type { Phase } from './craft/phases'

/* Coming down on a world, being there on foot, and going up again. The page keeps one, and shows it while she is away from space. */
export class LandScene implements Scene {
  phase: Phase = 'none'
  readonly here = new Here()
  readonly ship = new Shuttle()
  readonly spread: Spread
  readonly afoot: Afoot
  readonly way: Descent
  readonly board: Aboard
  readonly works: Works
  readonly glass: Glass
  readonly deeds: Deeds
  readonly danger: Danger
  readonly currents: Currents
  readonly hunters: Hunters
  readonly rivers: Rivers
  private readonly book: RiverBook
  private readonly lean = new Lean(this.here)
  readonly ashore: Ashore
  readonly fire: Fire
  readonly shores: Shores
  fall: Fall | null = null
  readonly puffs = new Puffs()
  readonly tracks = new Tracks()
  readonly beasts = new Beasts(this.here, this.puffs, this.tracks)
  readonly dealings: Dealings
  readonly lands: Lands
  readonly villages: Villages
  readonly voyage: Voyage
  readonly landfall: Landfall
  private readonly table: HandTable
  private readonly omens = new NearOmens()
  readonly camera = new Camera()
  readonly near: Near
  private readonly picture = new Picture(this)
  readonly leave = new Leave()
  readonly crossing = new Crossing(this)
  t = 0
  wait = 0
  /* Where he was sent when he climbs out. */
  private toward: Cell | null = null
  /* What he is shown besides himself as he first steps out. */
  look: Leans | null = null
  /* How dark it still is after a step through her door. */
  dark = 0
  /* How far the light of a dead sun is gone, 0 to 1. */
  readonly starless = new Soft(0, 1.1)
  w: number = UNFITTED.w
  h: number = UNFITTED.h
  news: News

  constructor(readonly ports: LandPorts) {
    this.news = ports.news()
    this.near = ports.near ?? new Near()
    this.spread = new Spread(ports.sow)
    this.way = new Descent(ports.calm)
    this.board = new Aboard((year, rate) => ports.runTo(year, this.spread.place, rate), ports.calm)
    this.afoot = new Afoot(this.here, this.ship, this.puffs, this.tracks, (at) => this.spread.wade(at, this.news), ports.finds.lore.grown, ports.calm)
    this.lands = new Lands(this.here, { landed: (g, fresh) => take(this, g, fresh), slept: (a) => this.board.dream.take(a), dried: (g) => { this.villages.arrive(g); this.works.line.frees() }, rivers: (world, all) => this.rivers.asked(world, all), worked: (world) => [...this.rivers.asked(world, true), ...this.deeds.on(world).map((k) => k.ground)].map((k) => k.spot) }, ports.finds.gifts)
    this.villages = new Villages(this.here, this.tracks, this.lands, { calm: ports.calm, puffs: this.puffs })
    this.voyage = new Voyage(this.villages.afar, this.ship, this.afoot, (whose) => beside(this, whose?.hamlet ?? undefined))
    const { needs, finds, gear } = ports
    this.deeds = ports.deeds ?? new Deeds()
    this.book = new RiverBook(ports.rivers ?? new RiverLog(), () => this.news.year)
    this.rivers = new Rivers(this.here, this.puffs, this.book, () => this.afoot.look(), (blow) => this.works.hands.answerers.send(blow))
    this.fire = new Fire(this.here, this.ship, ports.input)
    const { here, ship, puffs, tracks, spread } = this
    this.works = new Works({ here, ship, puffs, tracks, needs, finds, gear, pilot: this.afoot.pilot, yard: noYard(), water: (at) => waterAt(here, spread.patches, this.news, at), sow: (at) => spread.wade(at, this.news), worldOf: (limb) => ports.worldOf(limb), folk: this.villages.folk })
    this.beasts.wreck = () => this.works.bench.yard.wreck
    this.landfall = new Landfall(here, ship, this.works.full)
    this.table = new HandTable(this.works.bench, this.works.hands.loose)
    this.glass = new Glass(this.works, ports.input)
    this.shores = new Shores(this.here, this.villages.folk, ({ home }, by) => this.remembers(home.hamlet.hearth, by, true))
    this.works.hands.answerers.add(new RiverAnswers(this.here, this.rivers, this.lean))
    this.works.hands.answerers.add(new FolkAnswers(this.here, this.villages.folk, ({ home }, by, careless) => this.remembers(home.hamlet.hearth, by, careless)))
    this.danger = new Danger({ works: this.works, deeds: this.deeds, calm: ports.calm, year: () => this.news.year, folk: () => this.villages.folk.all })
    this.currents = new Currents({ works: this.works, calm: ports.calm, herds: () => this.beasts.herds, sunny: () => this.news.star === 'burns' && (this.here.ground?.sun.z ?? 0) > 0 })
    const { folk } = this.villages
    this.hunters = new Hunters({ works: this.works, beasts: this.beasts, danger: this.danger, deeds: this.deeds, gear, folk: () => folk.all, year: () => this.news.year, sunny: () => this.news.star === 'burns' })
    folk.minds = (dt, who) => this.works.line.souls.minds(dt, who) || this.danger.minds(dt, who) || this.hunters.minds(dt, who) || this.ashore.minds(dt, who)
    this.works.line.living = { folk: () => folk.all, boats: () => folk.places.flatMap((k) => k.boats), beasts: () => [...this.dealings.ropes.all(), ...this.hunters.hauls()] }
    this.dealings = new Dealings(this.beasts, this.works, this.afoot, () => this.news.year, (hearth, by) => this.remembers(hearth, by, false))
    this.ashore = new Ashore(this)
  }

  /* Harm to one who lives here, or lives by them, is the village's to remember, by its fire. */
  private remembers({ col, row }: Cell, by: By, careless: boolean): void {
    const ground = this.works.bench.yard.key
    if (ground !== null) {
      this.deeds.add({ ground, col, row, what: 'hurt', by, year: this.news.year, size: careless ? DEEDS.careless : DEEDS.hurt })
    }
  }

  /* What is painted is the whole picture, or from near a smaller sheet. */
  fit({ w, h }: Pick<Screen, 'w' | 'h'>): void {
    const { near } = this
    near.fit(w, h)
    this.w = near.w
    this.h = near.h
  }

  /* How near the view may come: not on her way through the air, and not while he sleeps the years away. */
  private get nearest(): number {
    const { board: { sleep, dream }, way, here } = this
    return way.q < 1 || here.ground === null || sleep.asleep || dream.share > 0 ? NEAREST.far : (NEARS[this.phase] ?? NEAREST.far)
  }

  /* She waits a little over the ground until the view is drawn back, and only then leaves it. */
  private get waits(): boolean {
    return this.way.q >= 1 && this.near.z > 1
  }

  private hover(dt: number): Trim {
    this.ship.still(dt, 2)
    return { high: SHIP.hover, power: 1, legs: 1, door: 0 }
  }

  begin(fall: Fall): void {
    this.news = this.ports.news()
    const hang = hangOf(fall.prep, fall.light, fall.time, fall.turn)
    const cell = fall.place ?? Math.max(0, cellOn(hang, fall.u, fall.v))
    this.fall = fall
    this.phase = 'down'
    this.wait = 0
    this.toward = null
    this.voyage.bound = null
    this.afoot.springs.brink.clear()
    this.ship.reset(fall.ship.heading)
    this.camera.put(MIDDLE)
    this.way.begin(fall, { u: fall.u, v: fall.v })
    this.spread.begin(fall.sysId, fall.moon < 0 ? fall.slot : -1)
    leave(this)
    this.board.begin()
    const { finds } = this.ports
    const cleft = finds.cleftOn(fall.slot, fall.moon)
    const yonder = cleft === null ? undefined : { south: cleft.south, pull: pullOf(fall.prep) }
    this.lands.open(fall, cell, { find: true, home: finds.spotOn(fall.slot, fall.moon), marks: fall.place !== undefined || this.ports.needs.grown.has('eye'), yonder }, this.news)
    this.way.look(this.here, this.ship, fall, this.w, this.h, true)
    this.starless.put(this.news.star === 'burns' ? 0 : 1)
    this.ports.input.forget()
  }

  step(s: number): void {
    if (this.fall === null || this.phase === 'none') {
      return
    }
    const dt = this.danger.slowed(s)
    this.t += dt
    this.crossing.step(dt)
    this.news = this.phase === 'aboard' ? this.omens.heard(this.ports.news(), this.danger, this.here.ground, this.ship) : this.ports.news()
    const hand = this.board.sleep.held ? readHand(this.ports.input) : NO_HAND
    const will = readWill(this.ports.input)
    if (LEAVES.has(this.phase) && !this.board.sleep.held) {
      will.rise = this.leave.step(dt, this.ports.input)
    } else {
      this.leave.away()
    }
    const trim = this[this.phase](dt, will, hand)
    const { needs, dash } = this.ports
    const inside = ABOARD.has(this.phase)
    needs.step(dt, trim.power * (this.phase === 'low' ? LOW.burns : 0.4), this.board.near, mendsFirst(this.ports.finds.lore, needs) ? THRIFT.first : 1)
    this.ship.step(dt, trim, 1 - needs.parts.legs)
    this.spread.step(dt, this.news, this.board.sleep.asleep)
    this.board.live(dt, inside, this.phase === 'up' || this.phase === 'low' || this.phase === 'hop', this.spread.shown(this.news), this.news, dash)
    /* Word that comes late still reaches one who flies on low. */
    if (this.phase === 'aboard' || this.here.ground === null || (this.phase === 'low' && this.lands.people === null)) {
      this.lands.people = this.news.people
    }
    this.lands.step(dt, this.news.prep, this.ship, this.news.turn)
    this.villages.step(dt, this.guests, this.board.dream, this.board.sleep.asleep)
    this.beasts.step(dt, companyOf(this.guests, this.danger, this.works.hands.flame !== null, this.hunters.threats))
    this.dealings.step(dt, this.board.sleep.asleep)
    this.rivers.step(dt, this.spread.shown(this.news), this.phase === 'foot' ? this.afoot.pilot : null)
    this.shores.step(dt, this.rivers.live)
    this.starless.step(this.news.star === 'burns' ? 0 : 1, dt)
    this.dark = Math.max(0, this.dark - dt / DOOR_S)
    this.follow(dt, this.fall)
    this.villages.afar.step(dt, this.way.q < 1 ? null : this.news.people, this.near, this.board.sillUp, this.way.q >= 1 && heardOf(this.ports.finds.lore, this.phase === 'low'))
    this.landfall.step(dt, this.phase === 'low', this.near, this.board.sillUp, this.villages.afar)
    this.puffs.under(dt, this.ship, this.way.q, this.here)
    this.puffs.step(dt)
    this.tracks.step(dt)
    this.afoot.springs.brink.step(dt, this.phase === 'foot' && !this.afoot.pilot.aloft)
    this.works.hands.rest(dt)
    if (this.board.sleep.asleep) {
      this.danger.fire.away.sleeps()
    }
    this.danger.step(dt, this.phase === 'foot', this.near)
    this.currents.step(dt, this.phase === 'foot')
    this.hunters.step(dt, { guests: this.guests, asleep: this.board.sleep.asleep, there: this.way.q >= 1 })
    this.glass.step(dt, this.phase === 'foot' && this.afoot.pilot.down > 0 ? null : (HOLDERS[this.phase] ?? null))
  }

  private get guests(): Guests {
    const { phase, ship } = this
    const aloft = phase === 'low' || (phase === 'set' && ship.z.x > 1) || ((phase === 'down' || phase === 'up') && this.way.q > 0.72)
    const { held, errand } = this.works.hands
    return { ship, aloft, pilot: phase === 'foot' ? this.afoot.pilot : null, table: this.table, bears: phase === 'foot' ? held.item : null, aims: errand?.what === 'give' ? errand.to.at : null }
  }

  private down(dt: number, will: Will): Trim {
    const { way, ship } = this
    way.sink(dt, this.here.ground !== null)
    ship.face(dt, way.q, FALL.turn)
    if (will.rise) {
      this.phase = 'up'
    } else if (way.q >= 1) {
      this.dark = way.dusk
      way.dusk = 0
      this.touch(will.keys)
    }
    return { high: SHIP.hover, power: smooth(0.62, 0.9, way.q), legs: smooth(0.74, 0.8, way.q), door: 0 }
  }

  /* She is over the ground now, and sets down on the nearest even place unless one flies her. */
  private touch(keys: boolean): void {
    const hard = this.fall?.fast ?? 0
    if (hard > 0.05) {
      this.ports.needs.harm('legs', 0.2 + 0.6 * hard)
      this.ship.slam(hard)
      this.puffs.burst(this.ship.col, this.ship.row)
    }
    this.phase = keys ? 'low' : 'set'
    this.ship.goal = this.even(this.ship)
  }

  even(at: { col: number; row: number }): { col: number; row: number } {
    return nearestEven(this.here, at, footSpots(this.ship.heading, SHIP.len), this.works.full)
  }

  up(dt: number): Trim {
    const { way, ship } = this
    if (this.waits) {
      return this.hover(dt)
    }
    if (way.q >= 1) {
      way.lift(this.here, ship)
    }
    ship.still(dt, 2)
    const { q } = way
    if (way.rise(dt)) {
      this.end(this.news.prep === null ? null : way.over)
    }
    return { high: SHIP.hover, power: mix(0.4, 1, smooth(0.5, 0.95, q)), legs: smooth(0.86, 0.98, q), door: 0 }
  }

  private hop(dt: number, will: Will): Trim {
    return this.waits ? this.hover(dt) : hop(this, dt, will)
  }

  private low(dt: number, will: Will): Trim {
    const { ship, here, villages: { afar } } = this
    const smoke = will.click !== null && afar.hit(will.click.x, will.click.y)
    if (smoke && this.voyage.follows()) {
      this.phase = 'hop'
    }
    const lead = this.fire.step(dt, will, smoke ? null : will.click)
    const { tap } = this.fire
    if (tap !== null && ship.isAt(here, tap.x, tap.y)) {
      this.phase = 'up'
    } else if (tap !== null) {
      setDown(this, here.under(tap.x, tap.y))
    }
    if (will.rise) {
      this.phase = 'up'
    }
    if (will.keys) {
      ship.goal = null
    } else if (will.act) {
      setDown(this)
    }
    const { push } = this.ports.needs
    if (lead !== null) {
      this.fire.burn(dt, this.works.hands.answerers)
      ship.goal = lead
      ship.seek(dt, FIRE.fast, push, here)
      ship.goal = null
      return { high: FIRE.high, power: 1, legs: 1, door: 0 }
    }
    if (ship.goal === null) {
      ship.fly(dt, will.x * LOW.push * push, will.y * LOW.push * push, !will.keys, here)
    } else if (ship.seek(dt, LOW.fast, push, here)) {
      this.phase = 'set'
    }
    return { high: SHIP.hover + Math.sin(this.t * SHIP.swayPace) * SHIP.sway, power: 1, legs: 1, door: 0 }
  }

  private set(dt: number, will: Will): Trim {
    const { ship } = this
    if (!ship.seek(dt, LOW.gentle, 1, this.here)) {
      return { ...STILL, high: SHIP.hover, power: 1 }
    }
    ship.still(dt, 6)
    if (will.keys && ship.z.x > LOW.free) {
      this.phase = 'low'
    }
    const landed = ship.z.x < 0.4
    this.wait = landed ? this.wait + dt : 0
    if (this.wait > LADDER.open) {
      this.wait = 0
      this.stepOut()
    }
    return { ...STILL, power: ship.z.x > 1.2 ? 1 : 0, door: landed ? 1 : 0 }
  }

  private stepOut(): void {
    this.phase = 'foot'
    this.afoot.out(this.toward)
    this.toward = null
    this.works.hands.hold.unload()
  }

  private foot(dt: number, told: Will): Trim {
    if (this.ashore.step(dt) || lies(dt, this.works.hands)) {
      return { ...STILL, door: 1 }
    }
    const will = this.voyage.seeks(told) ? { ...told, click: null } : told
    if (this.dealings.rides(will, this.ports.input)) {
      return { ...STILL, door: 1 }
    }
    if (isFree(this.afoot, this.works) && this.lean.step(dt, this.rivers.stone, will, this.ports.input, this.afoot.pilot)) {
      this.works.hands.drop()
      return { ...STILL, door: 1 }
    }
    if (this.afoot.step(dt, will, this.ports.input, this.works, (x, y) => this.ship.isAt(this.here, x, y))) {
      this.phase = 'in'
      this.wait = 0
      this.lands.board(this.spread.patches[0] ?? this.ship)
      this.works.hands.hold.gather()
    }
    return { ...STILL, door: 1 }
  }

  private in(dt: number): Trim {
    this.wait += dt
    this.afoot.climb(dt, this.wait)
    this.works.hands.held.climb(dt, this.wait * LADDER.pace)
    if (this.wait > LADDER.seen) {
      this.works.hands.stow()
    }
    if (this.wait > LADDER.climb) {
      this.ashore.care.heals()
      this.phase = 'aboard'
      this.wait = 0
      this.ports.input.forget()
      this.board.enter(this.voyage.bound === null ? null : 'away')
    }
    return { ...STILL, door: this.wait > LADDER.open ? 0 : 1 }
  }

  /* Aboard, and she stands where she stood: he sleeps, climbs out again or takes off. Where the world is gone, only space is left to him. */
  private aboard(dt: number, will: Will, hand: Hand): Trim {
    const { board, ship, ports, here, villages: { afar, rising } } = this
    const { mx, my } = ports.input
    if (this.news.prep === null) {
      return this.lose(dt)
    }
    const { chosen } = board
    const next = board.step(dt, will, { ship: ship.isAt(here, mx, my), mark: ship.isMark(here, mx, my), smoke: afar.hit(mx, my) && afar.whose?.village != null, out: ports.input.took(KEYS.hand[0]) }, rising.hear(dt, this.news, board), hand)
    if (board.chosen !== chosen) {
      const what = board.chosen
      this.toward = this.voyage.chose(what === 'away' || what === 'out' ? what : null, will.click, (x, y) => here.under(x, y))
    }
    if (next !== null) {
      this.lands.shut()
      ship.goal = null
      this.phase = next === 'rise' ? 'up' : next === 'away' ? 'hop' : next === 'hover' ? 'low' : 'set'
      this.wait = 0
    }
    return board.chosen === 'rise' || board.chosen === 'away' ? { ...STILL, high: SHIP.hover, power: 1 } : STILL
  }

  /* The world is no more: it grows dark, and then there is only space. */
  private lose(dt: number): Trim {
    this.board.lose(dt, this.news)
    this.wait += dt
    this.dark = Math.min(1, this.wait / LOST.dark)
    if (this.wait >= LOST.dark + LOST.stays) {
      this.lands.shut()
      this.end(null)
    }
    return STILL
  }

  /* Space has the whole picture again, whatever one looked at from near. */
  private end(over: { u: number; v: number } | null): void {
    this.phase = 'none'
    this.near.leave()
    this.fit(this.near.picture)
    this.ports.done(over)
  }

  private follow(dt: number, fall: Fall): void {
    const { here, ship, way, camera, near, danger: { shake } } = this
    if (this.phase === 'none') {
      return
    }
    const on = this.phase === 'foot' ? this.afoot.springs.eye : this.board.eye(ship, this.villages.hearth ?? this.spread.patches[0])
    const high = Math.max(0, here.height(on.col, on.row))
    const glance = this.phase === 'aboard' ? glanceAt(here, ship, this.board.steering.sign.at, near) : this.look
    const lean = this.danger.lean ?? glance
    const room = this.danger.lean === null ? camera.room(near, on, high, glance) : Infinity
    const least = this.phase === 'low' ? Math.min(near.whole, room) : 1
    near.step(dt, Math.max(least, Math.min(this.nearest, room)), lean?.fits, least)
    this.w = near.w
    this.h = near.h
    camera.follow(dt, on, ship, near, lean, high)
    if (way.q < 1) {
      way.look(here, ship, fall, this.w, this.h, this.phase === 'down')
    } else {
      camera.look(here, near, this.ports.calm ? 0 : Math.max(ship.shake, shake, this.works.hands.palm.jolt), this.t)
    }
    this.ports.input.see(near.z, near.fx, near.fy)
  }

  paint(p: Screen, nowS: number): void {
    if (this.fall !== null) {
      this.picture.paint(p, this.fall, nowS)
    }
  }

  /* She leaves this star: no years run on, and what is hers comes with her. */
  close(): void {
    this.ports.input.see(1, 0, 0)
    this.board.sleep.wake()
    this.works.leave()
    this.lands.close()
  }
}
