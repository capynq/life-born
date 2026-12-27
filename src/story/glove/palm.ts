import type { Answerers } from '../force/answerers'
import type { Blow, Target } from '../force/force'
import { BLOWS } from '../force/force.constants'
import type { Press } from '../force/use'
import type { Gear, Picked } from '../gear/gear'
import { seenAt, type Bench } from '../hands/bench'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { GLOVE, HAND, KICK, PALM } from './glove.constants'
import { flyWave, waveFrom, type Wave } from './wave'

interface Charge {
  target: Target
  /* The same as the hands hold on to it, for as long as the press lasts. */
  held: Target
  /* Seconds the press lasts, and whether it is one of the mouse. */
  t: number
  mouse: boolean
}

export const isGlove = (piece: string): boolean => piece === GLOVE

/* The glove at work: light gathers in the palm while a press lasts, and leaves it as a wave. */
export class Palm {
  waves: Wave[] = []
  charge: Charge | null = null
  /* What the pointer is on, if a press would push it at once. */
  aimed: Target | null = null
  /* 1 as a wave leaves, and how the picture jolts from it. */
  recoil = 0
  jolt = 0
  t = 0
  /* The way his arm goes. */
  dir = { x: 1, y: 0 }
  private rests = 0
  private unasked = 0

  constructor(private readonly bench: Bench, private readonly gear: Gear, private readonly answerers: Answerers) {}

  get worn(): boolean {
    return Object.keys(this.gear.table).includes(GLOVE) && this.gear.wears(GLOVE)
  }

  /* 0 to 1, how much of a full wave is in the palm. */
  get share(): number {
    const c = this.charge
    return c === null ? 0 : Math.min(1, c.t / this.lasts(c.target))
  }

  private lasts({ harms }: Target): number {
    return harms === true ? BLOWS.windup : (this.gear.table[GLOVE].charge ?? 0)
  }

  /* Light gathers for it from now on; what the hands are to hold on to, or null right after a wave. */
  takes(target: Target, mouse: boolean): Target | null {
    if (this.rests > 0) {
      return null
    }
    const held: Target = {
      get at() {
        return target.at
      },
      off: target.off,
      get stand() {
        return target.stand
      },
      near: (from) => target.near(from),
      harms: target.harms,
      hit: () => this.gathered(),
      over: () => this.charge?.held !== held || target.over?.() === true,
    }
    this.charge = { target, held, t: 0, mouse }
    return held
  }

  /* The living were wound up for already. */
  private gathered(): void {
    const c = this.charge
    if (c !== null && (c.target.harms === true || this.share >= 1)) {
      this.release(c.target, 1)
    }
  }

  /* What the pointer is on, asked for a few times a second: `pick` is null while the hands are taken. */
  looks(dt: number, pick: (() => Picked | null) | null): void {
    this.unasked += dt
    if (!this.worn || pick === null) {
      this.aimed = null
    } else if (this.unasked >= PALM.asks) {
      this.unasked = 0
      const got = pick()
      this.aimed = got !== null && isGlove(got.use.piece) && got.target.atOnce === true && got.target.near(this.bench.pilot) ? got.target : null
    }
  }

  drop(): void {
    this.charge = null
    this.aimed = null
  }

  clear(): void {
    this.drop()
    this.waves = []
  }

  /* The blow a wave of `share` would be, from where he stands now. */
  blowOf(target: Target, share: number): Blow {
    const { reach, strength } = this.gear.table[GLOVE]
    return { force: 'push', at: { col: this.bench.pilot.col, row: this.bench.pilot.row }, dir: this.wayTo(target.at), reach, strength: strength * share, by: 'pilot' }
  }

  /* Where that blow would send it. */
  goes(target: Target, share: number): Cell | null {
    return target.goes?.(this.blowOf(target, share)) ?? null
  }

  /* Away from him; right over his head, the way he looks. */
  private wayTo(at: Cell): { x: number; y: number } {
    const { pilot } = this.bench
    const x = at.col - pilot.col
    const y = (at.row - pilot.row) / FORE
    const d = Math.hypot(x, y)
    return d < 10 ? { x: Math.cos(pilot.look), y: Math.sin(pilot.look) } : { x: x / d, y: y / d }
  }

  /* `grips`: what the hands hold on to now. Let go of, it is thrown with what light there is. */
  step(dt: number, press: Press, grips: Target | null): void {
    this.rests = Math.max(0, this.rests - dt)
    const c = this.charge
    if (c === null) {
      return
    }
    this.dir = this.wayTo(c.target.at)
    if (grips === c.held) {
      c.t += dt
      return
    }
    const share = Math.max(PALM.least, this.share)
    this.charge = null
    if (!(c.mouse ? press.held : press.key) && c.target.harms !== true && c.target.over?.() !== true) {
      this.release(c.target, share)
    }
  }

  /* The wave leaves the palm, and he is thrown a step back. */
  private release(target: Target, share: number): void {
    const { pilot } = this.bench
    const blow = this.blowOf(target, share)
    this.charge = null
    this.dir = { ...blow.dir }
    this.waves.push(waveFrom(this.bench, this.hand, target, blow, share))
    pilot.vx -= blow.dir.x * KICK.back * share
    pilot.vy -= blow.dir.y * KICK.back * share
    this.recoil = 1
    this.jolt = KICK.jolt * share
    this.rests = PALM.rest
  }

  /* Where his palm is in the ground's picture. */
  get hand(): { x: number; y: number } {
    const { pilot, here } = this.bench
    return { x: pilot.col + this.dir.x * HAND.out, y: seenAt(here, pilot) - pilot.climb - HAND.breast + this.dir.y * HAND.out * 0.6 }
  }

  /* What goes on after the press, once he has made his step. */
  rest(dt: number): void {
    this.t += dt
    this.bench.pilot.gloved = this.worn
    this.bench.pilot.lit = Math.max(this.share, this.recoil)
    this.recoil = Math.max(0, this.recoil - dt / KICK.poses)
    this.jolt = Math.max(0, this.jolt - dt * KICK.calms * KICK.jolt)
    if (this.share > 0 || this.recoil > 0) {
      this.bench.pilot.turn(this.dir.x, this.dir.y * FORE)
    }
    this.waves = this.waves.filter((w) => flyWave(w, dt, this.bench, this.answerers))
  }
}
