import { clamp, smooth } from '../base/math'
import { Soft } from '../base/soft'
import { Grown, type GrownState } from '../grow/grown'
import { calls, spend, type Spare } from '../grow/spares'
import { COSTS } from '../hurt/hurt.constants'
import { Hurts } from '../hurt/hurts'
import { Breath } from './breath'
import { WEAK } from './breath.constants'
import { LAST, PARTS, SOUND, SPARE, START } from './ship.constants'

export type Part = (typeof PARTS)[number]
export type Parts = Record<Part, number>
/* As a save keeps it. */
export interface NeedsState {
  fuel: number
  air: number
  parts: Parts
  worst: Parts
  side: 1 | -1
  clock: number
  /* The plates of iron she carries, each by its shape. */
  hold?: number[]
  /* What she keeps for the time she needs it. */
  spare?: Spare[]
  /* The parts she has grown and what she carries for the next. */
  grown?: GrownState
}

export type Need = 'fuel' | 'hull' | 'air'

const GAUGES: readonly Need[] = ['fuel', 'hull', 'air']

const follower = (x: number): Soft => new Soft(x, 2.4)

/* What she lives on and how her parts are. Nothing here ever ends the flight: an empty one only makes her slow. */
export class Needs {
  fuel = START.fuel
  air = START.air
  readonly parts: Parts = { ...START.parts }
  /* The worst each has been: what was broken since is patched, not new. */
  readonly worst: Parts = { engine: 1 - START.parts.engine, fins: 1 - START.parts.fins, window: 0, legs: 1 - START.parts.legs }
  /* The fin that is hurt: 1 her right one, -1 her left one. */
  side: 1 | -1 = -1
  /* How bright a gauge answers when something was brought. */
  readonly lit: Record<Need, number> = { fuel: 0, hull: 0, air: 0 }
  /* What the gauges show: they swing to the truth, they never jump. */
  readonly shown = { fuel: follower(START.fuel), air: follower(START.air), engine: follower(START.parts.engine), fins: follower(START.parts.fins), window: follower(START.parts.window), legs: follower(START.parts.legs) }
  /* The ship's old clock, in turns of its long hand; it runs slower near a world. */
  clock = 0.31
  pace = 1
  readonly hold: number[] = []
  readonly spare: Spare[] = []
  /* Seconds since the last of them did its work. */
  spentS: number = SPARE.goesS
  readonly grown = new Grown()
  /* How the want of air is felt; a save does not keep it. */
  readonly breath: Breath
  readonly hurts = new Hurts()
  private t = 0

  constructor(calm = false) {
    this.breath = new Breath(calm)
  }

  get state(): NeedsState {
    const { fuel, air, side, clock } = this
    return { fuel, air, side, clock, parts: { ...this.parts }, worst: { ...this.worst }, hold: [...this.hold], ...(this.spare.length === 0 ? {} : { spare: [...this.spare] }), grown: this.grown.state }
  }

  /* She is as she was: no gauge swings to it. */
  restore(kept: NeedsState): void {
    this.fuel = kept.fuel
    this.air = kept.air
    this.side = kept.side
    this.clock = kept.clock
    this.hold.splice(0, Infinity, ...(kept.hold ?? []))
    this.spare.splice(0, Infinity, ...(kept.spare ?? []))
    this.grown.restore(kept.grown ?? { limbs: [], pieces: [] })
    /* He goes on aboard, and there he is whole. */
    this.hurts.forget()
    this.shown.fuel.put(kept.fuel)
    this.shown.air.put(kept.air)
    for (const k of PARTS) {
      this.parts[k] = kept.parts[k]
      this.worst[k] = kept.worst[k]
      this.shown[k].put(kept.parts[k])
    }
  }

  hurt(part: Part): boolean {
    return this.parts[part] <= SOUND
  }

  /* How much of the push is there now: thin fuel and a burnt engine come in gulps. */
  get cough(): number {
    const k = Math.max(1 - smooth(0.02, 0.2, this.fuel), 0.8 * (1 - smooth(0.1, 0.62, this.parts.engine)))
    return k === 0 ? 1 : 1 - k * 0.55 * smooth(0.25, 0.8, Math.sin(this.t * 5.1) * Math.sin(this.t * 1.7 + 1) + 0.25)
  }

  get push(): number {
    return (this.fuel > 0 ? 1 : 0.42) * (0.55 + 0.45 * smooth(0, 0.75, this.parts.engine)) * this.cough * (1 - WEAK.push * this.breath.want)
  }

  /* How hard her nose is drawn to the right while she burns: that nozzle is the weak one. */
  get pull(): number {
    return 0.62 * (1 - smooth(0, 0.85, this.parts.engine))
  }

  /* How well she turns, and how well to the side of the hurt fin. */
  get swing(): number {
    return 1 - WEAK.swing * this.breath.want
  }

  get lame(): number {
    return 0.34 + 0.66 * smooth(0, 0.9, this.parts.fins)
  }

  get mist(): number {
    return 1 - smooth(0.06, 0.42, this.air)
  }

  /* `breath`: how much of her air he takes, 1 on a ground. */
  step(dt: number, burn: number, near: number, breath = 1): void {
    this.t += dt
    this.fuel = clamp(this.fuel - (burn * dt) / LAST.tank)
    this.air = clamp(this.air - (dt / LAST.breath) * breath * (1 + 1.8 * (1 - this.parts.window)) * (1 + COSTS.leaks * this.hurts.marks.sleeve))
    this.hurts.step(dt)
    this.breath.step(dt, this.air)
    this.spends(dt)
    this.pace += (1 - 0.9 * near - this.pace) * Math.min(1, dt * 1.5)
    this.clock += dt * this.pace * 0.05
    for (const k of GAUGES) {
      this.lit[k] = Math.max(0, this.lit[k] - dt * 0.55)
    }
    this.shown.fuel.step(this.fuel, dt)
    this.shown.air.step(this.air, dt)
    for (const k of PARTS) {
      this.shown[k].step(this.parts[k], dt)
      this.worst[k] = Math.max(this.worst[k], 1 - this.parts[k])
    }
  }

  /* What she kept does its work by itself, one after the other. */
  private spends(dt: number): void {
    this.spentS += dt
    const at = this.spentS < SPARE.goesS ? -1 : this.spare.findIndex((k) => calls(k, this))
    if (at >= 0) {
      spend(this.spare.splice(at, 1)[0], this)
      this.spentS = 0
    }
  }

  drink(dt: number, rate: number): void {
    if (this.fuel < 1 && rate > 0) {
      this.fuel = clamp(this.fuel + rate * dt)
      this.lit.fuel = Math.max(this.lit.fuel, 0.7)
    }
  }

  /* What was brought to her: a breath of air, a little fuel. Its gauge answers. */
  give({ air, fuel }: { air: number; fuel: number }): void {
    this.air = clamp(this.air + air)
    this.fuel = clamp(this.fuel + fuel)
    if (air > 0) {
      this.lit.air = 1
      this.breath.fresh()
    }
    this.lit.fuel = fuel > 0 ? 1 : this.lit.fuel
  }

  /* A plate is welded on: much better, and whole when little was missing. */
  mend(part: Part, by: number, whole: number): void {
    const v = this.parts[part] + by
    this.parts[part] = v > whole ? 1 : v
    this.lit.hull = 1
  }

  harm(part: Part, much: number): void {
    this.parts[part] = clamp(this.parts[part] - much)
  }

  /* A blow is felt where it falls: before her on the window, behind her on the engine, else on that fin. `at` is the bearing from her nose. */
  blow(at: number, much: number): void {
    const a = Math.abs(at)
    if (a < 0.75) {
      this.harm('window', much)
    } else if (a > 2.3) {
      this.harm('engine', much)
    } else {
      if (this.parts.fins > 0.8) {
        this.side = at > 0 ? 1 : -1
      }
      this.harm('fins', much)
    }
  }
}
