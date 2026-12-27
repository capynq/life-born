import { clamp, mix } from '../base/math'
import { castTo } from '../flight/point/cast'
import { NEARBY } from '../flight/point/pointing.constants'
import { Anew } from '../force/anew'
import { BLOWS } from '../force/force.constants'
import type { Target } from '../force/force'
import type { Press, Use } from '../force/use'
import type { Gear } from '../gear/gear'
import { groundAt, seenAt, type Bench } from '../hands/bench'
import { FORE } from '../land/ground/ground.constants'
import { NAY } from '../land/pilot/pilot.constants'
import { BREAST, type Arcs, type Spot } from './arcs/arcs'
import { BLOW, CHARGE, ROD, SEEK, TURNS } from './rod.constants'
import { grounded, pointed, sought } from './seek'

/* What the pilot's picture shows of it. */
export interface RodSeen {
  inHand: boolean
  full: number
  /* 0 to 1: light gathers, or just left it. */
  lit: number
}

interface Gather {
  held: Target
  t: number
}

const gap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y)

/* From his feet to his hand and from there to the tip, in cells of the picture. */
const TIP = { up: 9.5, out: 20 } as const

/* The spark rod at work: it is raised while the key is down, he turns with it, and as it is let go it cracks. What light it has left is seen on it, and comes back by itself. */
export class Rod {
  full = 1
  /* What a second gives it: the sky decides. */
  fills: number = 1 / CHARGE.dark
  gather: Gather | null = null
  /* What the spark goes to as soon as it is whole. */
  aimed: Target | null = null
  dir = { x: 1, y: 0 }
  recoil = 0
  /* It has just cracked. */
  blew = false
  /* Where the pointer lies while it leads him. */
  private point: Spot | null = null
  private readonly anew = new Anew()
  private rests = 0
  private readonly shown = { chosen: ROD, charge: this }

  constructor(private readonly bench: Bench, private readonly gear: Gear, readonly arcs: Arcs) {}

  get worn(): boolean {
    return Object.keys(this.gear.table).includes(ROD) && this.gear.wears(ROD)
  }

  get inHand(): boolean {
    return this.worn && this.gear.chosen === ROD
  }

  /* It as the picture beside F shows it. */
  get tool(): { chosen: string; charge: { readonly full: number } } | null {
    return this.inHand ? this.shown : null
  }

  /* 0 to 1, how much of a whole blow is gathered: no more than there is light for. */
  get share(): number {
    return this.gather === null ? 0 : Math.min(clamp(this.gather.t / BLOWS.windup), clamp((this.full - CHARGE.tap) / (CHARGE.full - CHARGE.tap)))
  }

  /* Whether it would gather light now: there is enough left and it has come to rest. */
  get ready(): boolean {
    return this.full >= CHARGE.tap && this.rests <= 0
  }

  /* The key goes down: `use` holds him still for as long as it lasts. `point`: the pointer, if it leads. */
  raise(use: Use, point: Spot | null = null): void {
    const { pilot } = this.bench
    if (!this.ready) {
      pilot.nay = this.rests > 0 ? pilot.nay : NAY.s
      this.recoil = Math.max(this.recoil, 0.3)
      return
    }
    const held: Target = { at: pilot, off: 0, stand: pilot, near: () => true, hit: () => undefined, over: () => this.gather?.held !== held }
    const way = point === null ? pilot.look : this.toward(point)
    this.dir = { x: Math.cos(way), y: Math.sin(way) }
    this.gather = { held, t: 0 }
    this.anew.begin()
    this.point = point
    use.begin(held, { force: 'shock', reach: SEEK.reach, strength: 1, by: 'pilot' }, pilot, null)
  }

  drop(): void {
    this.gather = null
    this.aimed = null
  }

  clear(): void {
    this.drop()
    this.blew = false
    this.arcs.clear()
  }

  /* Where the light sits, in the ground's picture. */
  get tip(): Spot {
    const { pilot, here } = this.bench
    return { x: pilot.col + this.dir.x * TIP.out, y: seenAt(here, pilot) - pilot.climb - TIP.up + this.dir.y * TIP.out * 0.6 }
  }

  /* `grips`: what the hands hold on to now. Let go of, it cracks. */
  step(dt: number, press: Press, grips: Target | null): void {
    this.rests = Math.max(0, this.rests - dt)
    const g = this.gather
    if (g === null) {
      return
    }
    if (grips !== g.held) {
      if (press.key) {
        this.drop()
      } else {
        this.crack()
      }
      return
    }
    g.t += dt
    this.point = !this.anew.step(press) && press.leads === true ? { x: press.x, y: press.y } : null
    if (this.point !== null) {
      this.turns(this.toward(this.point), dt)
    } else if (press.wx !== 0 || press.wy !== 0) {
      this.turns(Math.atan2(press.wy, press.wx), dt)
    }
    /* What it shows is what it would strike if he let go now. */
    this.aimed = this.seeks(this.share >= BLOW.ripe)
  }

  /* The way over the ground from his breast to a place of the picture. */
  private toward({ x, y }: Spot): number {
    const { pilot, here } = this.bench
    return Math.atan2((y - seenAt(here, pilot) + pilot.climb + BREAST) / FORE, x - pilot.col)
  }

  private turns(to: number, dt: number): void {
    const a = Math.atan2(this.dir.y, this.dir.x)
    const off = Math.atan2(Math.sin(to - a), Math.cos(to - a))
    const now = a + clamp(off, -TURNS * dt, TURNS * dt)
    this.dir = { x: Math.cos(now), y: Math.sin(now) }
  }

  private seeks(ripe: boolean): Target | null {
    const { bench: { pilot }, point, arcs } = this
    const all = arcs.near(pilot, SEEK.reach + SEEK.draws, ripe)
    return (point === null ? null : pointed(pilot, all, (k) => gap(arcs.seen(k), point) - (k.wide ?? 0))) ?? sought(pilot, this.dir, all)
  }

  /* Something a spark would go to is at a place of the picture, but too far off: where his reach ends on the way there. */
  short(on: Spot): Spot | null {
    const { bench: { pilot, here }, arcs } = this
    const off = (k: Target): number => gap(arcs.seen(k), on) - (k.wide ?? 0)
    if (pointed(pilot, arcs.near(pilot, SEEK.reach + SEEK.draws, true), off) !== null || !arcs.near(groundAt(here, on.x, on.y + BREAST), NEARBY.catch, true).some((k) => off(k) < NEARBY.catch)) {
      return null
    }
    return castTo({ x: pilot.col, y: seenAt(here, pilot) - BREAST }, on, 0, SEEK.reach, FORE)
  }

  /* It strikes what the ring was on, or the ground. */
  private crack(): void {
    const { pilot, here } = this.bench
    const { share } = this
    const to = this.seeks(share >= BLOW.ripe) ?? grounded(here, pilot, this.dir)
    this.drop()
    this.full = Math.max(0, this.full - mix(CHARGE.tap, CHARGE.full, share))
    this.recoil = 1
    this.blew = true
    this.rests = BLOW.rest
    pilot.vx -= this.dir.x * 14 * share
    pilot.vy -= this.dir.y * 14 * share
    this.arcs.cast(this.tip, to, share >= BLOW.ripe ? 1 : mix(BLOW.least, 0.9, share), 'pilot')
  }

  /* Lightning went into it. */
  drinks(): void {
    this.full = 1
    this.recoil = 1
  }

  rest(dt: number): void {
    const { pilot } = this.bench
    this.full = Math.min(1, this.full + dt * (this.gather === null ? this.fills : 0))
    this.recoil = Math.max(0, this.recoil - dt / BLOW.kicks)
    if (this.gather !== null) {
      pilot.turn(this.dir.x, this.dir.y * FORE)
    }
    pilot.rod = this.worn ? { inHand: this.inHand, full: this.full, lit: Math.max(this.share, this.recoil) } : null
    this.arcs.step(dt)
  }
}
