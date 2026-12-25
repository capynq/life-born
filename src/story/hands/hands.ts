import { clamp } from '../base/math'
import type { Cell } from '../land/here'
import { LADDER, LEAD_S } from '../land/land.constants'
import { apart, groundAt, seenAt, type Bench } from './bench'
import { ARM, GIVES, PLATE, TORCH } from './hands.constants'
import { GLAD, SPARKS, WATERY } from './things/inks.constants'
import { Held } from './held'
import { HullSpots, type Goal } from './hullSpots'
import { NO_ID, type Item, type Thing } from './things/load'
import { Loose } from './things/loose'
import { Nearby } from './things/nearby'
import { Seam, type Reach } from './weld/seam'
import { Torch } from './weld/torch'

type Errand = { what: 'take'; thing: Thing } | { what: 'put'; to: Goal } | { what: 'weld'; seam: Seam; ship: boolean } | { what: 'scoop'; at: Cell }

/* Taking, putting down, throwing and welding, each by an own act: a press, a pull or a key, never by standing and waiting. */
export class Hands {
  /* How bright the hatch answers when something went in. */
  glad = 0
  /* A short press on her is the way home, even where a seam is open: welding is a press that is held. */
  homeward = false
  t = 0
  readonly spots: HullSpots
  readonly loose: Loose
  readonly torch: Torch
  readonly held: Held
  readonly nearby: Nearby
  private errand: Errand | null = null
  private pressed = 0
  private moved = 0
  private fromArms = false
  private from = { x: 0, y: 0 }

  constructor(private readonly bench: Bench) {
    this.spots = new HullSpots(bench)
    this.loose = new Loose(bench, this.spots, (item, to) => this.arrive(item, to))
    this.held = new Held(bench, this.spots)
    this.nearby = new Nearby(bench)
    this.torch = new Torch(bench, this.spots, (seam) => this.mended(seam))
  }

  get busy(): boolean {
    return this.torch.flame !== null
  }

  /* Every plate that is hers, wherever it is now. */
  get plates(): number[] {
    const { needs } = this.bench
    const { spots, loose, held } = this
    const items = [...loose.astray, ...spots.seams.filter((k) => k.left > 0).map((k) => k.item), ...loose.sent.map((k) => k.item), ...(held.item === null ? [] : [held.item])]
    return [...needs.hold, ...items.filter((k) => k.kind === 'iron').map((k) => k.shape)]
  }

  /* Another ground: what was not welded yet goes back into her hold. */
  clear(): void {
    const { spots, loose } = this
    this.stow()
    for (const k of loose.astray) {
      loose.drop(k)
      this.keep(k)
    }
    for (const { left, item } of spots.seams.splice(0)) {
      if (left > 0) {
        this.bench.needs.hold.push(item.shape)
      }
    }
    for (const { item } of loose.sent.splice(0)) {
      this.keep(item)
    }
    this.errand = null
    this.torch.flame = null
    this.nearby.clear()
  }

  /* He has other things to do now. */
  drop(): void {
    this.errand = null
    this.homeward = false
  }

  private lift(k: Thing): void {
    const { finds, yard, here } = this.bench
    this.loose.drop(k)
    if (yard.key !== null) {
      finds.take(yard.key, k.id)
    }
    this.held.raise({ kind: k.kind, shape: k.shape, id: k.id }, k.col, seenAt(here, k) - (k.air?.z ?? 0))
    this.loose.dust(k, 2)
  }

  private scoop(at: Cell): void {
    const kind = this.bench.water(at)
    if (kind !== null) {
      this.held.raise({ kind, shape: 0, id: NO_ID }, at.col, seenAt(this.bench.here, at))
      this.bench.tracks.ring(at.col, at.row)
      this.loose.spray(at, kind, 7)
    }
  }

  /* The button goes down at a place of the picture, over the ship or not. True when the hands have it. */
  press(x: number, y: number, ship: boolean): boolean {
    this.pressed = 0
    this.moved = 0
    this.from = { x, y }
    this.errand = null
    this.homeward = false
    return this.held.item === null ? this.pressEmpty(x, y, ship) : this.pressLaden(this.held.item, x, y, ship)
  }

  private pressEmpty(x: number, y: number, ship: boolean): boolean {
    const { bench, spots } = this
    const { pilot, here } = bench
    const seam = spots.seamAt(x, y, TORCH.seam)
    if (seam !== null) {
      pilot.goal = spots.stand(seam.part)
      this.errand = { what: 'weld', seam, ship }
      return true
    }
    this.fromArms = false
    const k = this.nearby.at(x, y)
    if (k !== null) {
      if (apart(k, pilot) < ARM.reach) {
        this.lift(k)
        this.held.grip = true
      } else {
        this.errand = { what: 'take', thing: k }
        pilot.goal = { col: k.col + (pilot.col < k.col ? -9 : 9), row: k.row + 1 }
      }
      return true
    }
    const at = groundAt(here, x, y)
    if (ship || bench.water(at) === null) {
      return false
    }
    if (apart(at, pilot) >= ARM.pool) {
      /* He walks there as to any place, and lifts it when he stands in it. */
      this.errand = { what: 'scoop', at }
      return false
    }
    this.scoop(at)
    this.held.grip = true
    return true
  }

  private pressLaden({ kind }: Item, x: number, y: number, ship: boolean): boolean {
    if (Math.hypot(x - this.held.at.x, y - this.held.at.y) < ARM.own) {
      this.held.grip = true
      this.fromArms = true
      return true
    }
    if (kind !== 'iron' && this.nearby.at(x, y) !== null) {
      this.lay()
      return this.pressEmpty(x, y, ship)
    }
    if (!ship && this.spots.takes(kind, x, y, 9) === null) {
      return false
    }
    const to = this.spots.takes(kind, x, y, 60) ?? 'hatch'
    this.errand = { what: 'put', to }
    this.bench.pilot.goal = this.spots.stand(to)
    return true
  }

  /* The button comes up: a short press leaves the thing in his arms, or sets it down if it was there; a longer one lets it go as it moves. */
  private release(): void {
    const brief = this.pressed < ARM.brief && this.moved < ARM.still
    if (brief && this.errand?.what === 'weld' && this.errand.ship) {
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

  /* Gently, a step before him. */
  private lay(): void {
    const { face, left } = this.bench.pilot
    this.letGo(face === 'side' ? (left ? -38 : 38) : 0, face === 'back' ? -40 : face === 'front' ? 40 : 6, 22)
  }

  private letGo(vx: number, vy: number, up: number | null = null): void {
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
    this.loose.toss(item, at, { z: below ? 2 : Math.max(2, feet - y), vc: vx * k, vr: vy * k * 0.75, vz: up ?? clamp(-vy * k * 0.35 + v * k * 0.2, -40, 70) })
  }

  private send(to: Goal): void {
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
    this.loose.cheer(this.spots.at(to), row, 9, 26, item.kind === 'iron' ? GLAD : WATERY[0])
    if (to === 'hatch') {
      this.keep(item)
    } else if (this.spots.wants(to)) {
      this.spots.seams.push(new Seam(to, item))
    } else {
      this.keep(item)
    }
  }

  private keep({ kind, shape }: Item): void {
    const { needs } = this.bench
    this.glad = 1
    if (kind === 'iron') {
      needs.hold.push(shape)
    } else {
      needs.give(GIVES[kind])
    }
  }

  /* What he bears goes aboard with him. */
  stow(): void {
    const { item } = this.held
    if (item !== null) {
      this.held.empty()
      this.keep(item)
    }
  }

  /* What she carried comes out with him, as much of it as she needs. */
  unload(): void {
    const { needs, ship } = this.bench
    const lying = this.bench.yard.things.filter((k) => k.out === true).length
    needs.hold.splice(0, Math.max(0, this.spots.wanting.length - lying)).forEach((shape, k) => {
      const side = k % 2 === 1 ? 1 : -1
      this.loose.toss({ kind: 'iron', shape, id: NO_ID }, { col: ship.col + side * 4, row: ship.row + LADDER.row + 5 }, { z: 9, vc: side * (26 + 9 * k), vr: 12 + 5 * k, vz: 30 }, true)
    })
  }

  /* What came out and was not used goes back in. */
  gather(): void {
    for (const k of this.bench.yard.things.filter((q) => q.id === NO_ID)) {
      this.loose.drop(k)
      this.loose.send(k, k.col, seenAt(this.bench.here, k), 'hatch')
    }
  }

  private mended(seam: Seam): void {
    this.bench.needs.mend(seam.part, PLATE.mends, PLATE.whole)
    this.loose.cheer(this.spots.at(seam.part), this.bench.ship.row + 14, TORCH.ring, 46, SPARKS[0])
  }

  /* The one key for everything: weld, put, throw, take. */
  private key(): void {
    const { bench, spots, nearby } = this
    const { item, feet } = this.held
    this.errand = null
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
    } else if (this.torch.strike()) {
      this.bench.pilot.stop()
    } else if (nearby.thing !== null) {
      this.lift(nearby.thing)
    } else if (nearby.pool !== null) {
      this.scoop(nearby.pool)
    }
  }

  step(dt: number, r: Reach): void {
    const keys = r.wx !== 0 || r.wy !== 0
    this.pressed += dt
    this.moved = Math.max(this.moved, Math.hypot(r.x - this.from.x, r.y - this.from.y))
    if (!r.held) {
      this.release()
    }
    if (r.pressed && !this.busy) {
      this.key()
    }
    this.torch.step(dt, r)
    if (keys) {
      this.errand = null
    }
    this.run(r)
    this.held.step(dt, r, this.pressed)
    this.nearby.step(dt, this.held.item === null && !this.busy)
  }

  /* What goes on whether he is there or not. */
  rest(dt: number): void {
    this.t += dt
    this.glad = Math.max(0, this.glad - dt * 0.9)
    this.loose.step(dt)
    this.spots.step(dt)
  }

  /* What was asked for is done when he is there. */
  private run(r: Reach): void {
    const k = this.errand
    const { pilot } = this.bench
    if (k === null) {
      return
    }
    if (k.what === 'take') {
      this.runTake(k.thing, r.held)
    } else if (k.what === 'scoop') {
      /* A button that stays down leads him instead. */
      const led = r.held && this.pressed > LEAD_S
      if (led || pilot.goal === null) {
        this.errand = null
        if (!led) {
          this.scoop(apart(k.at, pilot) < ARM.pool ? k.at : pilot)
        }
      }
    } else if (k.what === 'put') {
      const h = this.spots.at(k.to)
      if (apart(this.spots.stand(k.to), pilot) < 7 || Math.hypot(h.x - pilot.col, h.y - this.held.feet + ARM.breast) < 26) {
        pilot.goal = null
        this.send(k.to)
      } else if (pilot.goal === null) {
        this.errand = null
      }
    } else if (this.torch.near(k.seam)) {
      pilot.goal = null
      this.errand = null
      if (r.held) {
        this.torch.light(k.seam, r)
      }
    } else if (pilot.goal === null) {
      this.errand = null
    }
  }

  private runTake(k: Thing, held: boolean): void {
    const { pilot, yard } = this.bench
    const d = apart(k, pilot)
    if (!yard.things.includes(k)) {
      this.errand = null
    } else if (d < ARM.near || (pilot.goal === null && d < ARM.reach)) {
      this.lift(k)
      pilot.goal = null
      this.errand = null
      this.held.grip = held
      this.fromArms = false
      this.pressed = 1
    } else if (pilot.goal === null) {
      this.errand = null
    }
  }
}
