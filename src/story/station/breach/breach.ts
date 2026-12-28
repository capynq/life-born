import { clamp, hash } from '../../base/math'
import type { Spot } from '../plans/plan'
import type { BreachKept, HomeKept } from '../within/deeds/kept'
import type { Dwellers } from '../within/folk/dwellers'
import { roomAt } from '../within/folk/dwellers'
import { LIVING } from '../plans/yardRooms.constants'
import { AIR, AMID, DOOR, HOLE, PLATE, RAILS, REACHES, RELIT, ROCK, SEAM, WHEN } from './breach.constants'
import { Plight } from './plight'
import { dueOn } from './when'
import { inRoom, Wind } from './wind'

const HOOKS: readonly Spot[] = RAILS.slice(0, 2)
const NONE: readonly Spot[] = []

/* `blows`: the air goes; `still`: it is gone, and the room is given up; `shut`: he has closed it, now or long ago. */
export type Phase = 'none' | 'blows' | 'still' | 'shut'

/* A rock goes through the wall of the room they live in: the air that goes, the door that shuts, what he does about it, and what is left of it. */
export class Breach {
  /* Has it come at once, for a look at it. */
  static soon = false

  phase: Phase = 'none'
  /* Seconds since the rock, and since it was closed. */
  t = Infinity
  shutS = Infinity
  /* How much air there is, how much of it goes just now, and how far the flame has closed it. */
  air = 1
  leak = 0
  seam = 0
  /* How far the plate is on its way to the hole; 1 when it lies there, null as long as nobody took one. */
  plate: number | null = null
  burns = false
  /* How far the door to the well is shut. */
  door = 0
  /* How much the red lamps burn. */
  red = 0
  readonly plight: Plight
  readonly wind: Wind
  private inS = 0
  /* Since he last came out of the lock. */
  private staysS = 0
  private barred = false
  private due: number | null = null
  /* It was closed before he came: they have made it theirs. */
  old = false

  constructor(private readonly kept: HomeKept, private readonly folk: Dwellers, private readonly of: { civ: number; calm: boolean; saves(): void }) {
    this.plight = new Plight(folk, of.calm)
    this.wind = new Wind(this, of.calm)
    if (kept.breach !== undefined) {
      this.comesBack(kept.breach)
    }
  }

  /* As it was left. */
  private comesBack({ shut, seam, top }: BreachKept): void {
    this.phase = shut ? 'shut' : 'still'
    this.old = shut
    this.t = ROCK.longAgo
    this.seam = seam
    this.plate = top ? 1 : null
    if (!shut) {
      this.gives()
    }
  }

  /* The room is not for them now. */
  private gives(): void {
    this.phase = 'still'
    this.air = 0
    this.leak = this.red = 0
    this.door = 1
    this.barred = true
    this.plight.over()
    this.folk.leaves()
  }

  /* One can stand under an open hole. */
  get open(): boolean {
    return this.phase === 'blows' || this.phase === 'still'
  }

  /* There is something for his flame: the top is on its way there, or he has begun with a plate of his own. */
  get ready(): boolean {
    return this.plate !== null || this.seam > 0
  }

  /* What the wind brings goes through it. */
  get gapes(): boolean {
    return this.phase === 'blows' && !this.ready
  }

  /* No way leads through the door to the well. */
  get bars(): boolean {
    return this.barred
  }

  /* The lamps of the room: 0 to 1 for the one over that column. */
  lit(x: number): number {
    if (this.open) {
      return 0
    }
    if (this.shutS === Infinity) {
      return 1
    }
    const { from, soft, first, apart, takes } = RELIT
    let light = 0
    for (let k = 0; k < from.length; k++) {
      const to = k === 0 ? Infinity : from[k - 1]
      const on = clamp((this.shutS - first - k * apart) / takes)
      light += on * clamp((x - from[k]) / soft + 0.5) * clamp((to - x) / soft + 0.5)
    }
    return clamp(light)
  }

  /* All of them burn. */
  get bright(): boolean {
    return !this.open && this.shutS > RELIT.first + RELIT.apart * RELIT.from.length
  }

  /* The table has its top on the wall yet. */
  get bare(): boolean {
    return this.plate !== null && !this.old
  }

  /* He is out of the house: whatever still blew is over, and the door stays shut on it. */
  away(): void {
    if (this.inS === 0) {
      return
    }
    this.inS = 0
    if (this.phase === 'blows') {
      this.gives()
    } else if (this.phase === 'shut') {
      this.shutS = Infinity
      this.air = 1
      this.door = this.leak = this.red = 0
      this.old = true
      this.barred = this.folk.sealed = false
      this.plight.over()
    }
  }

  private enters(): void {
    const { kept, of } = this
    kept.visits = (kept.visits ?? 0) + 1
    this.due = kept.breach === undefined ? dueOn(of.civ, kept.visits) : null
    of.saves()
  }

  /* `him`: his middle while he is in there; `free`: nothing else presses him now. True when the way to the well has just opened or shut. */
  step(dt: number, him: Spot | null, free: boolean): boolean {
    this.staysS = him === null || him.x < LIVING.x0 ? 0 : this.staysS + dt
    if (him !== null) {
      if (this.inS === 0) {
        this.enters()
      }
      this.inS += dt
    }
    if (this.phase === 'none') {
      if (him !== null && this.comes(him, free)) {
        this.strikes()
      }
      return false
    }
    this.t += dt
    this.shutS += dt
    if (this.plate !== null && this.plate < 1) {
      this.plate = Math.min(1, this.plate + dt / PLATE.fliesS)
    }
    this.breathes(dt)
    this.plight.step(dt, { him, blows: this.phase === 'blows', shut: this.phase === 'shut', door: this.door, t: this.t, shutS: this.shutS })
    return this.moves(dt, him)
  }

  private comes(him: Spot, free: boolean): boolean {
    const { soon } = Breach
    const amid = him.x > AMID.x0 && him.x < AMID.x1 && inRoom(him)
    return free && amid && (soon ? this.inS > 1.5 : this.due !== null && this.inS > this.due && this.staysS > WHEN.stays) && this.folk.all.some((q) => roomAt(q.x) === 'living')
  }

  strikes(): void {
    Breach.soon = false
    this.phase = 'blows'
    this.wind.begins()
    this.t = 0
    this.leak = 0
    this.kept.breach = { seam: 0, top: false, shut: false, limp: true }
    this.kept.out = this.kept.out.filter((k) => k !== 'living')
    this.kept.grown = Math.max(0, this.kept.grown - 1)
    this.folk.sealed = true
    this.plight.begin()
    this.of.saves()
  }

  private breathes(dt: number): void {
    const covered = this.plate === 1 ? AIR.plate : 1
    const goes = this.phase === 'blows' ? covered * (1 - 0.8 * this.seam) * clamp(this.air / 0.2) : 0
    this.leak += (goes - this.leak) * (1 - Math.exp(-dt * (this.t < 0.5 ? 14 : AIR.eases)))
    this.red += ((this.phase === 'blows' ? 1 : 0) - this.red) * (1 - Math.exp(-dt * 3))
    if (this.phase === 'blows') {
      this.air = Math.max(0, this.air - (dt * goes) / AIR.lastsS)
      if (this.air < AIR.least) {
        this.air = 0
        this.phase = 'still'
        this.plight.late()
      }
    } else if (this.phase === 'shut') {
      this.air = Math.min(1, this.air + dt / AIR.backS)
    }
  }

  /* It slams once those who run are through, and opens again when there is air behind it. */
  private moves(dt: number, him: Spot | null): boolean {
    const { shutS, opensS, x0, x1 } = DOOR
    /* It knows a suit: whoever wears one may go through it, there and back. */
    const stands = him !== null && him.x > x0 - DOOR.knows && him.x < x1 + DOOR.knows
    const shuts = !stands && (this.phase === 'shut' ? this.air < DOOR.air : !this.plight.waits(this.t))
    this.door = clamp(this.door + (shuts ? dt / shutS : -dt / opensS))
    const barred = this.door > 0.45
    const other = barred !== this.barred
    this.barred = barred
    if (other && barred) {
      this.plight.shuts()
    }
    this.folk.sealed = this.phase !== 'shut' || this.air < DOOR.air
    return other
  }

  /* His arm comes up to it. */
  near(m: Spot): boolean {
    return this.open && Math.abs(m.x - HOLE.x) < REACHES.beside && Math.hypot(m.x - HOLE.x, m.y - HOLE.y) < REACHES.far
  }

  /* What a hook can hold on to while it blows. */
  get rails(): readonly Spot[] {
    return this.phase === 'blows' ? HOOKS : NONE
  }

  /* He is in the room it is in. */
  beside(m: Spot): boolean {
    return inRoom(m)
  }

  slaps(): void {
    this.plate = 0
    if (this.kept.breach !== undefined) {
      this.kept.breach.top = true
      this.of.saves()
    }
  }

  /* His flame on it, as long as he holds it there. What he has closed stays closed. True while it burns. */
  welds(dt: number, on: boolean, m: Spot): boolean {
    this.burns = on && this.near(m)
    const { breach } = this.kept
    if (!this.burns || breach === undefined) {
      return false
    }
    this.seam = Math.min(1, this.seam + dt / (this.plate === null ? SEAM.bareS : SEAM.plateS))
    breach.seam = this.seam
    if (this.seam === 1) {
      breach.shut = true
      this.phase = 'shut'
      this.shutS = 0
      this.burns = false
      this.plight.saved()
      this.of.saves()
    }
    return true
  }

  /* So far the picture is thrown about, in cells; never for calm eyes. */
  get jog(): Spot {
    const left = this.of.calm ? 0 : clamp(1 - this.t / ROCK.jogS)
    this.jogs.x = left === 0 ? 0 : ROCK.jog * left * left * Math.sin(this.t * 41)
    this.jogs.y = left === 0 ? 0 : ROCK.jog * left * left * Math.cos(this.t * 33 + hash(3, 1))
    return this.jogs
  }

  /* No two are torn alike. */
  get salt(): number {
    return this.of.civ * 17
  }

  private readonly jogs: Spot = { x: 0, y: 0 }
}
