import { clamp } from '../base/math'
import { Answerers } from '../force/answerers'
import { Either } from '../force/either'
import { Use } from '../force/use'
import { Gear, type Picked } from '../gear/gear'
import { isPiece, type Piece } from '../grow/grown'
import type { Cell } from '../land/here'
import { groundAt, seenAt, type Bench } from './bench'
import { goUse, run, type Errand } from './errands'
import { ARM, TORCH } from './hands.constants'
import { GLAD, WATERY } from './things/inks.constants'
import { clasp } from '../yonder/clasp'
import { Held } from './held'
import { Hold } from './hold'
import { HullSpots, type Goal } from './hullSpots'
import { GIVEN, isBall, NO_ID, type Item, type Thing } from './things/load'
import { Loose } from './things/loose'
import { Nearby } from './things/nearby'
import { keyEmpty, pressEmpty } from './press/empty'
import { Pushed } from './things/pushed'
import { Seam, type Reach } from './weld/seam'
import { Torch } from './weld/torch'

/* Taking, putting down, throwing and using gear, each by an own act: a press, a pull or a key, never by standing and waiting. */
export class Hands {
  /* A short press on her is the way home, with what he bears and even where a seam is open: welding is a press that is held. */
  homeward = false
  t = 0
  readonly spots: HullSpots
  readonly loose: Loose
  readonly torch: Torch
  readonly held: Held
  readonly nearby: Nearby
  readonly hold: Hold
  readonly gear: Gear
  /* All here that answers a force, and the gear at work on one of them. */
  readonly answerers = new Answerers()
  readonly use: Use
  /* A press on what has an answer without gear too: not yet known to be short or held. */
  readonly either = new Either()
  errand: Errand | null = null
  pressed = 0
  private moved = 0
  fromArms = false
  private from = { x: 0, y: 0 }

  constructor(readonly bench: Bench) {
    this.spots = new HullSpots(bench)
    this.gear = bench.gear ?? new Gear()
    this.loose = new Loose(bench, this.spots, (item, to) => this.arrive(item, to), this.answerers, this.gear.table)
    this.hold = new Hold(bench, this.spots, this.loose)
    this.held = new Held(bench, this.spots)
    this.nearby = new Nearby(bench)
    this.use = new Use(() => {
      bench.pilot.stop()
      bench.pilot.goal = null
    })
    this.torch = new Torch(bench, this.spots, (seam) => this.hold.closed(seam), this.use, this.gear.table)
    this.answerers.add(this.torch)
    this.answerers.add(new Pushed(bench, this.loose))
  }

  get busy(): boolean {
    return this.use.target !== null
  }

  /* What is hers and not in her hold: in his hands, in the air, lying about, or in an open seam. */
  private get out(): Item[] {
    const { spots, loose, held } = this
    return [...loose.astray, ...spots.seams.filter((k) => k.left > 0).map((k) => k.item), ...loose.sent.map((k) => k.item), ...(held.item === null ? [] : [held.item])]
  }

  /* Every plate that is hers, wherever it is now. */
  get plates(): number[] {
    return [...this.bench.needs.hold, ...this.out.filter((k) => k.kind === 'iron').map((k) => k.shape)]
  }

  /* And every piece she can grow with. */
  get pieces(): Piece[] {
    return [...this.bench.needs.grown.pieces, ...this.out.map((k) => k.kind).filter(isPiece)]
  }

  /* Another ground: what was not welded yet goes back into her hold. */
  clear(): void {
    const { spots, loose } = this
    this.stow()
    for (const k of loose.astray) {
      loose.drop(k)
      this.hold.keep(k)
    }
    spots.seams.splice(0).forEach((k) => this.hold.undo(k))
    for (const { item } of loose.sent.splice(0)) {
      this.hold.keep(item)
    }
    this.errand = null
    this.answerers.clear()
    this.gear.putAway()
    this.nearby.clear()
  }

  /* He has other things to do now. */
  drop(): void {
    this.errand = null
    this.homeward = false
    this.halt()
  }

  /* What goes on only while he is at it stops: nothing is begun or worked on behind his back. */
  halt(): void {
    this.use.end()
    this.either.clear()
  }

  lift(k: Thing): void {
    const { finds, yard, here } = this.bench
    this.loose.drop(k)
    if (yard.key !== null) {
      finds.take(yard.key, k.id)
    }
    if (k.kind === 'hoops') {
      clasp(this.bench, this.loose, k)
      return
    }
    this.held.raise({ kind: k.kind, shape: k.shape, id: k.id }, k.col, seenAt(here, k) - (k.air?.z ?? 0))
    this.loose.dust(k, 2)
  }

  scoop(at: Cell): void {
    const kind = this.bench.water(at)
    if (kind !== null) {
      this.held.raise({ kind, shape: 0, id: NO_ID }, at.col, seenAt(this.bench.here, at))
      this.bench.tracks.ring(at.col, at.row)
      this.loose.spray(at, kind, 7)
    }
  }

  /* The gear that answers what is at a place of the picture, if any does. */
  pickAt(x: number, y: number): Picked | null {
    return this.gear.pick((force, spare, reach) => this.answerers.aim(force, x, y, spare, reach))
  }

  /* `at`: the pointer, where it is used by hand, and then he goes after what gets away; null by the key. */
  wield(picked: Picked, at: { x: number; y: number } | null): void {
    const { use: { piece, force }, target } = picked
    const { reach, strength } = this.gear.table[piece]
    this.use.begin(target, { force, reach, strength, by: 'pilot' }, this.bench.pilot, at, () => goUse(this, picked, false))
  }

  /* The button goes down at a place of the picture, over the ship or not. True when the hands have it. */
  press(x: number, y: number, ship: boolean): boolean {
    this.pressed = 0
    this.moved = 0
    this.from = { x, y }
    this.errand = null
    this.homeward = false
    this.either.clear()
    return this.held.item === null ? pressEmpty(this, x, y, ship) : this.pressLaden(this.held.item, x, y, ship)
  }

  private pressLaden({ kind }: Item, x: number, y: number, ship: boolean): boolean {
    if (Math.hypot(x - this.held.at.x, y - this.held.at.y) < ARM.own) {
      this.held.grip = true
      this.fromArms = true
      return true
    }
    if (isBall(kind) && this.nearby.at(x, y) !== null) {
      this.lay()
      return pressEmpty(this, x, y, ship)
    }
    const to = this.spots.takes(kind, x, y, ARM.part)
    if (to === null || to === 'hatch') {
      const who = to === null ? this.bench.folk.at(x, y) : null
      this.homeward = who === null && (ship || to !== null)
      this.errand = who === null ? null : { what: 'give', to: who, sent: null }
      return this.homeward || who !== null
    }
    this.errand = { what: 'put', to }
    this.bench.pilot.goal = this.spots.stand(to)
    return true
  }

  /* The button comes up: a short press leaves the thing in his arms, or sets it down if it was there; a longer one lets it go as it moves. */
  private release(): void {
    const brief = this.pressed < ARM.brief && this.moved < ARM.still
    if (brief && this.errand?.what === 'use' && this.errand.ship) {
      this.errand = null
      this.homeward = true
    }
    if (!this.held.grip) {
      return
    }
    this.held.grip = false
    if (!brief) {
      this.letGo(this.held.way.x, this.held.way.y)
    } else if (this.fromArms) {
      this.lay()
    }
  }

  /* Gently, a step before him; `given`: to one of those who live here. */
  lay(given = false): void {
    const { face, left } = this.bench.pilot
    this.letGo(face === 'side' ? (left ? -38 : 38) : 0, face === 'back' ? -40 : face === 'front' ? 40 : 6, 22, given)
  }

  private letGo(vx: number, vy: number, up: number | null = null, given = false): void {
    const { held, bench } = this
    const { item, feet } = held
    if (item === null) {
      return
    }
    const { x, y } = held.at
    const to = this.spots.takes(item.kind, x, y, 15)
    if (to !== null) {
      this.send(to)
      return
    }
    const v = Math.hypot(vx, vy)
    const k = Math.min(1, ARM.swift / (v || 1))
    const below = y > feet + 3
    const at = below ? groundAt(bench.here, x, y) : { col: x, row: bench.pilot.row + 1 }
    held.empty()
    this.loose.toss(item, at, { z: below ? 2 : Math.max(2, feet - y), vc: vx * k, vr: vy * k * 0.75, vz: up ?? clamp(-vy * k * 0.35 + v * k * 0.2, -40, 70) }, { laid: item.id !== GIVEN, given })
  }

  send(to: Goal): void {
    const { item, at } = this.held
    if (item !== null) {
      this.held.empty()
      this.errand = null
      this.loose.send(item, at.x, at.y, to)
    }
  }

  /* It has come to where it belongs. */
  private arrive(item: Item, to: Goal): void {
    const row = this.bench.ship.row + 14
    this.loose.cheer(this.spots.at(to), row, 9, 26, isBall(item.kind) ? WATERY[0] : GLAD)
    if (to === 'hatch') {
      this.hold.keep(item)
    } else if (this.spots.wants(to)) {
      this.spots.seams.push(new Seam(to, item))
    } else {
      this.hold.keep(item)
    }
  }

  /* What he bears goes aboard with him. */
  stow(): void {
    this.halt()
    const { item } = this.held
    if (item !== null) {
      this.held.empty()
      this.hold.keep(item)
    }
  }

  /* The one key for everything: weld, put, throw, take. */
  private key(): void {
    const { bench, spots } = this
    const { item, feet } = this.held
    this.errand = null
    this.either.clear()
    if (item !== null) {
      const { pilot } = bench
      const h = spots.at('hatch')
      const beside = Math.hypot(h.x - pilot.col, h.y - feet + 8) < TORCH.key
      const to = beside ? spots.takes(item.kind, pilot.col, feet - ARM.near, 60) : null
      if (to === null) {
        this.lay()
      } else {
        this.send(to)
      }
    } else {
      keyEmpty(this)
    }
  }

  step(dt: number, r: Reach): void {
    const keys = r.wx !== 0 || r.wy !== 0
    this.pressed += dt
    this.moved = Math.max(this.moved, Math.hypot(r.x - this.from.x, r.y - this.from.y))
    this.either.step(dt, r, this.moved >= ARM.still)
    if (!r.held) {
      this.release()
    }
    /* A load in his arms puts gear away. */
    if (this.held.item !== null) {
      this.gear.putAway()
      this.use.end()
    } else if (r.pick !== undefined && r.pick >= 0) {
      this.gear.choose(r.pick)
    }
    if (r.pressed && !this.busy) {
      this.key()
    }
    this.use.step(dt, r)
    if (keys) {
      this.errand = null
    }
    run(this, r)
    this.held.step(dt, r, this.pressed)
    this.nearby.step(dt, this.held.item === null && !this.busy)
  }

  /* The springs have him: what he bears goes with him. */
  ride(dt: number): void {
    this.held.ride(dt)
  }

  /* What goes on whether he is there or not. */
  rest(dt: number): void {
    this.t += dt
    this.hold.step(dt)
    this.loose.step(dt)
    this.answerers.step(dt)
    this.spots.step(dt)
  }
}
