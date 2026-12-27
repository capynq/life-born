import { clamp, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Palm } from '../../glove/palm'
import type { Wave } from '../../glove/wave'
import type { Bench } from '../../hands/bench'
import { moved } from '../../land/edge/moved'
import type { Cell } from '../../land/here'
import { DAWN } from '../danger.constants'
import type { Rock } from '../rock'
import { paintDawn } from './dawn'
import { Gusts } from './gust'
import { paintRock } from './paintRock'
import { paintFlash, paintRing } from './paintRing'
import { paintSpot } from './paintSpot'
import { Shadows } from './shadows'
import { Trail } from './trail'

const PUSH = { bends: 0.55, reach: 60, blows: 90 } as const

/* All that is seen of a rock that falls: its light over the land, the shadows it throws, its smoke, the spot, and the blast. */
export class Show {
  private readonly trail = new Trail()
  private readonly shadows = new Shadows()
  private readonly gusts = new Gusts()
  private readonly met = new WeakSet<Wave>()
  /* How strong its light is, and where it was last. */
  private lit = 0
  private at = { x: 0, y: 0 }
  private ring: { at: Cell; age: number } | null = null

  constructor(private readonly bench: Bench, private readonly calm: boolean) {}

  clear(): void {
    this.trail.clear()
    this.gusts.clear()
    this.lit = 0
    this.ring = null
  }

  /* All of it over the ground she flies on to, that lies `by` from this one. */
  carry(rock: Rock | null, by: Cell): void {
    this.trail.carry(by)
    this.gusts.carry(by)
    this.at = { x: this.at.x - by.col, y: this.at.y - by.row }
    if (this.ring !== null) {
      this.ring.at = moved(this.ring.at, by)
    }
    if (rock !== null && this.bench.here.ground !== null) {
      this.shadows.begin(this.bench.here.ground, rock.to)
    }
  }

  begin(rock: Rock): void {
    this.trail.begin(rock)
    this.lit = 0
    if (this.bench.here.ground !== null) {
      this.shadows.begin(this.bench.here.ground, rock.to)
    }
  }

  /* It is down: a last flash, and a blast over the land. */
  strike(at: Cell, dry: boolean): void {
    this.lit = this.calm ? DAWN.last : 1.1
    this.gusts.add(at, 1)
    this.ring = { at, age: 0 }
    if (dry) {
      this.trail.burst(this.at.x, this.at.y)
    }
  }

  step(dt: number, rock: Rock | null, palm: Palm): void {
    this.trail.step(dt, rock)
    this.gusts.step(dt)
    if (this.ring !== null) {
      this.ring.age += dt
      this.ring = this.ring.age > 1 ? null : this.ring
    }
    if (rock === null) {
      this.lit = Math.max(0, this.lit - dt / DAWN.goes)
    } else {
      this.at = rock.seen
      const near = rock.flung ? 1 - smooth(60, 300, rock.z) * 0.5 : rock.near ** 2.4
      const to = (DAWN.first + (DAWN.last - DAWN.first) * near) * smooth(0, DAWN.comes, rock.age)
      this.lit += (to - this.lit) * (1 - Math.exp(-dt * 6))
    }
    for (const w of palm.waves) {
      if (!this.met.has(w)) {
        this.met.add(w)
        this.gusts.add(this.bench.pilot, PUSH.bends * w.share)
      }
      this.trail.blow(w.x, w.y, w.ux, w.uy, PUSH.reach, PUSH.blows * dt * 10)
    }
  }

  /* On the ground, before anything that stands there. */
  under(p: Screen, rock: Rock | null, alive: readonly Cell[]): void {
    const { here } = this.bench
    if (rock !== null) {
      this.shadows.paint(p, here, rock, clamp(this.lit * 1.25, 0, 1), alive)
      paintSpot(p, here, rock)
    }
    if (this.ring !== null) {
      paintRing(p, here, this.ring.at, this.ring.age)
    }
    this.gusts.paint(p, here)
  }

  /* Over all else: its light, its smoke and itself. */
  over(p: Screen, rock: Rock | null, t: number): void {
    const { here } = this.bench
    paintDawn(p, here, this.at, Math.min(1, this.lit))
    this.trail.paint(p, here)
    if (this.ring !== null && !this.calm) {
      paintFlash(p, here, this.at, this.ring.age)
    }
    if (rock !== null) {
      paintRock(p, here, rock, t)
    }
  }
}
