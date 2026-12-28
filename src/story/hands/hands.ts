import { Answerers } from '../force/answerers'
import { Either } from '../force/either'
import { Use } from '../force/use'
import { Gear, type Picked } from '../gear/gear'
import { takesLine } from '../land/line/find/find'
import { Arcs } from '../rod/arcs/arcs'
import { struckBy } from '../hurt/blow'
import { Rod } from '../rod/rod'
import { ROD } from '../rod/rod.constants'
import { takesRod } from '../rod/storm/takesRod'
import { isGarb } from '../suit/suit.constants'
import { Doff } from '../suit/doff'
import { stepSuit } from '../suit/rest'
import { puts } from '../suit/wear'
import { don } from '../glove/gloveFind'
import { isGlove, Palm } from '../glove/palm'
import { isPiece, type Piece } from '../grow/grown'
import type { Cell } from '../land/here'
import { seenAt, type Bench } from './bench'
import { goPut, goUse, run, type Errand } from './errands'
import { ARM, TORCH } from './hands.constants'
import { clasp } from '../yonder/clasp'
import { Held } from './held'
import { Hold } from './hold'
import { HullSpots, type Goal } from './hullSpots'
import { NO_ID, type Item, type Thing } from './things/load'
import { Left } from './things/left'
import { Loose } from './things/loose'
import { Nearby } from './things/nearby'
import { Afar } from './press/afar'
import { pressEmpty } from './press/empty'
import { Grip } from './press/grip'
import { letGo } from './press/letGo'
import { pressLaden } from './press/laden'
import { reachOf, type Deed } from './press/reach'
import { toolDeed } from './press/tool'
import { Pushed } from './things/pushed'
import { Flare } from './weld/flare'
import type { Reach, Spot } from './weld/seam'
import { Torch } from './weld/torch'

/* Taking, putting down, throwing and using gear, each by an own act: a press, a pull or a key, never by standing and waiting. */
export class Hands {
  /* A short press on her is the way home, with what he bears and even where a seam is open: welding is a press that is held. */
  homeward = false
  t = 0
  readonly spots: HullSpots
  readonly loose: Loose
  readonly left = new Left()
  readonly torch: Torch
  readonly flare: Flare
  readonly held: Held
  readonly nearby: Nearby
  readonly hold: Hold
  readonly gear: Gear
  /* All here that answers a force, and the gear at work on one of them. */
  readonly answerers = new Answerers()
  readonly use: Use
  /* A press on what has an answer without gear too: not yet known to be short or held. */
  readonly either = new Either()
  readonly palm: Palm
  readonly rod: Rod
  readonly afar = new Afar()
  readonly grip = new Grip()
  readonly doff = new Doff()
  errand: Errand | null = null
  /* Shoots the line on his belt. With the line in hand F does it, save for a seam in reach or what falls on him (`press/tool.ts`). Null while he has none. */
  shoots: (() => void) | null = null
  /* What lives here and lets him up on its back. Null where there is none. */
  mounts: (() => (Deed & { at: Cell }) | null) | null = null
  /* What makes him whole again, where he is hurt and it is at hand. */
  mends: (() => Deed | null) | null = null
  /* Where the pointer lies in the picture of the ground while it leads his tools, else null. */
  pointer: { x: number; y: number } | null = null
  /* What E would do now. */
  ringed: Deed | null = null
  /* A key's deed has set him going in this step. */
  sent = false
  pressed = 0
  private moved = 0
  fromArms = false
  /* What the last blow knocked out of his arms. */
  fell: Thing | null = null
  private from = { x: 0, y: 0 }
  /* The button has just set him to something. */
  private begun = false

  constructor(readonly bench: Bench) {
    this.spots = new HullSpots(bench)
    this.gear = bench.gear ?? new Gear()
    this.loose = new Loose(bench, this.spots, (item, to) => this.hold.arrive(item, to), this.answerers, this.gear.table)
    this.hold = new Hold(bench, this.spots, this.loose)
    this.held = new Held(bench, this.spots)
    this.nearby = new Nearby(bench)
    this.use = new Use(() => {
      bench.pilot.stop()
      bench.pilot.goal = null
    })
    this.palm = new Palm(bench, this.gear, this.answerers)
    this.rod = new Rod(bench, this.gear, new Arcs(bench, this.answerers, (much) => struckBy(this, much)))
    this.torch = new Torch(bench, this.spots, (seam) => this.hold.closed(seam), this.use, this.gear.table)
    this.flare = new Flare(bench, this.use, this.gear, () => this.pointer)
    this.answerers.add(this.torch)
    this.answerers.add(new Pushed(bench, this.loose))
  }

  /* What burns at his torch, on a seam or in the dark. */
  get flame(): (Spot & { readonly hot: boolean }) | null {
    return this.torch.flame ?? this.flare.flame
  }

  get busy(): boolean {
    return this.use.target !== null
  }

  /* What is hers and not in her hold: in his hands, in the air, lying about, in an open seam, or on its way to one who has not got it yet. */
  private get out(): Item[] {
    const { spots, loose, left, held, bench: { folk } } = this
    return [...folk.flying(), ...loose.astray, ...left.hers, ...spots.seams.filter((k) => k.left > 0).map((k) => k.item), ...loose.sent.map((k) => k.item), ...(held.item === null ? [] : [held.item])]
  }

  /* Every plate that is hers, wherever it is now. */
  get plates(): number[] {
    return [...this.bench.needs.hold, ...this.out.filter((k) => k.kind === 'iron').map((k) => k.shape)]
  }

  /* And every piece she can grow with. */
  get pieces(): Piece[] {
    return [...this.bench.needs.grown.pieces, ...this.out.map((k) => k.kind).filter(isPiece)]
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
    this.palm.drop()
    this.rod.drop()
    this.held.grip = false
    this.grip.clear()
    this.doff.clear()
    this.pointer = null
    this.afar.end = null
  }

  lift(k: Thing): void {
    const { here } = this.bench
    this.loose.drop(k)
    if (k.kind === 'hoops') {
      clasp(this.bench, this.loose, k)
      return
    }
    if (k.kind === 'glove') {
      don(this.gear, this.bench, this.loose, { x: k.col, y: seenAt(here, k) - 2 })
      return
    }
    if (k.kind === 'line') {
      takesLine(this.gear, this.bench, this.loose, { x: k.col, y: seenAt(here, k) - 2 })
      return
    }
    if (k.kind === ROD) {
      takesRod(this.gear, this.bench, this.loose, { x: k.col, y: seenAt(here, k) - 2 })
      return
    }
    if (isGarb(k.kind)) {
      puts(this, k.kind, { col: k.col, row: k.row })
      return
    }
    this.held.raise({ kind: k.kind, shape: k.shape, id: k.id }, k.col, seenAt(here, k) - (k.air?.z ?? 0))
    this.loose.dust(k, 2)
  }

  scoop(at: Cell): void {
    const kind = this.bench.water(at)
    if (kind !== null) {
      this.held.scoop({ kind, shape: 0, id: NO_ID }, at.col, seenAt(this.bench.here, at))
      this.bench.tracks.ring(at.col, at.row)
      this.loose.spray(at, kind, 7)
    }
  }

  /* The gear that answers what is at a place of the picture, if any does. */
  pickAt(x: number, y: number): Picked | null {
    return this.gear.pick((force, spare, reach) => this.answerers.aim(force, x, y, spare, reach))
  }

  /* `at`: the pointer, where that leads it; `keyed`: by the key, else by the button, and then he goes after what gets away. */
  wield(picked: Picked, at: { x: number; y: number } | null, keyed = at === null): void {
    const { use: { piece, force }, target } = picked
    const held = isGlove(piece) ? this.palm.takes(target, !keyed) : target
    if (held === null) {
      return
    }
    const { reach, strength } = this.gear.table[piece]
    this.use.begin(held, { force, reach, strength, by: 'pilot' }, this.bench.pilot, at, () => goUse(this, picked, false), keyed)
  }

  /* A press of the button, and what he was at is over. */
  begins(x: number, y: number): void {
    if (this.errand !== null) {
      this.bench.pilot.goal = null
    }
    this.pressed = 0
    this.moved = 0
    this.from = { x, y }
    this.errand = null
    this.homeward = false
    this.begun = true
    this.either.clear()
  }

  /* The press draws at what it took, and is no click. */
  get pulled(): boolean {
    return this.moved >= ARM.still || this.pressed >= ARM.brief
  }

  /* The button goes down at a place of the picture, over the ship or not. True when the hands have it. */
  press(x: number, y: number, ship: boolean): boolean {
    this.begins(x, y)
    return this.held.item === null ? pressEmpty(this, x, y, ship) : pressLaden(this, this.held.item, x, y, ship)
  }

  /* The button comes up: a short press leaves the thing in his arms, or sets it down if it was there; a longer one lets it go as it moves, or over a place on her that takes it. Nobody let go of what the page `lost`: that stays in his arms. */
  private release({ x, y, walks, lost = false }: Reach): void {
    const brief = !this.pulled
    if (brief && this.errand?.what === 'use' && this.errand.ship) {
      this.errand = null
      this.homeward = true
    }
    if (!this.held.grip) {
      return
    }
    this.held.grip = false
    const { item } = this.held
    const to = brief || lost || walks === true || item === null || !this.spots.by ? null : this.spots.takes(item.kind, x, y, ARM.near)
    if (lost) {
      return
    }
    if (to !== null) {
      goPut(this, to)
      this.begun = true
    } else if (!brief) {
      letGo(this, this.held.way.x, this.held.way.y)
    } else if (this.fromArms) {
      this.hand()
    }
  }

  /* Into the arms of the one who stands there for it, or down before him. */
  hand(given = false): void {
    const { held: { item, at }, bench: { folk, pilot, yard, finds } } = this
    const taken = item === null ? null : folk.take(item, pilot, at)
    if (taken === null) {
      this.lay(given)
    } else if (taken && item !== null) {
      this.held.empty()
      if (yard.key !== null) {
        finds.take(yard.key, item.id)
      }
    }
  }

  /* Gently, a step before him; `given`: to one of those who live here. */
  lay(given = false): void {
    const { face, left } = this.bench.pilot
    letGo(this, face === 'side' ? (left ? -38 : 38) : 0, face === 'back' ? -40 : face === 'front' ? 40 : 6, 22, given)
  }

  send(to: Goal): void {
    const { item, at } = this.held
    if (item !== null) {
      this.held.empty()
      this.errand = null
      this.loose.send(item, at.x, at.y, to)
      this.grip.sent(to)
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

  /* What the key would put into her now, and where; null where it would only lay it down. */
  get fits(): Goal | null {
    const { bench: { pilot }, spots, held: { item, feet } } = this
    const h = spots.at('hatch')
    if (item === null) {
      return null
    }
    /* What is open on her comes before her hatch, on whichever side of her it is. */
    const part = spots.by ? spots.nearest(item.kind, pilot) : null
    return part ?? (Math.hypot(h.x - pilot.col, h.y - feet + 8) < TORCH.key ? spots.takes(item.kind, pilot.col, feet - ARM.near, 60) : null)
  }

  /* E, his hands: the one ringed thing. None is ringed while he is on an errand or sent home, and then it does nothing. */
  private deed(): boolean {
    const deed = this.errand !== null || this.homeward ? null : reachOf(this)
    if (deed === null) {
      return false
    }
    this.either.clear()
    if (deed.aboard !== true && this.pointer === null) {
      this.gear.habit.did('keys')
    }
    deed.run()
    return true
  }

  step(dt: number, r: Reach): void {
    const keys = r.wx !== 0 || r.wy !== 0
    this.pointer = r.leads === true ? { x: r.x, y: r.y } : null
    this.pressed += dt
    this.moved = Math.max(this.moved, Math.hypot(r.x - this.from.x, r.y - this.from.y))
    this.either.step(dt, r, this.moved >= ARM.still)
    if (!r.held) {
      this.release(r)
    }
    /* A load in his arms goes before the gear, which waits in its place. */
    if (this.held.item !== null) {
      this.use.end()
    }
    if (r.pick !== undefined && r.pick >= 0) {
      this.gear.choose(r.pick)
    }
    let did = r.pressed && !this.busy && this.deed()
    this.doff.step(dt, this, r, did)
    did ||= this.begun
    this.begun = false
    if (r.tooled === true && !this.busy) {
      this.errand = null
      toolDeed(this).run()
      did = true
    }
    this.use.step(dt, r)
    this.palm.step(dt, r, this.use.target)
    this.rod.step(dt, r, this.use.target)
    this.palm.looks(dt, r.hovers !== false && this.held.item === null && !this.busy ? () => this.pickAt(r.x, r.y) : null)
    this.afar.step(dt, this)
    this.sent = did && (this.errand !== null || this.homeward)
    /* The walking keys that were down already call nothing off. */
    if (keys && !this.sent) {
      this.errand = null
    }
    run(this, r)
    this.held.step(dt, r, this.pressed)
    this.nearby.step(dt, this.held.item === null && !this.busy)
    this.grip.step(dt, this, r)
    this.ringed = this.busy || this.errand !== null || this.homeward ? null : reachOf(this)
  }

  /* The springs have him: what he bears goes with him. `reach`: the button has hold of him, and may yet take the mask off. */
  ride(dt: number, reach: Reach | null = null): void {
    this.doff.rides(dt, this, reach)
    this.held.ride(dt)
  }

  /* What goes on whether he is there or not. */
  rest(dt: number): void {
    this.t += dt
    this.hold.step(dt)
    this.loose.step(dt)
    this.answerers.step(dt)
    this.palm.rest(dt)
    this.rod.rest(dt)
    this.spots.step(dt)
    stepSuit(dt, this)
  }
}
