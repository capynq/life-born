import { clamp } from '../../base/math'
import type { Faults } from '../faults/faults'
import type { Spot } from '../plans/plan'
import type { Space } from './house/space'
import type { Walker } from '../walk/walker'
import { NOISE } from './keeper.constants'

/* One noise, running out through the metal. `reach`: how far it is heard; `glass`: it was the bottle. */
export interface Ring { x: number; y: number; reach: number; t: number; heard: boolean; glass: boolean }

/* What he does that is to be heard: his boots, what he strikes, his flame. Who floats and touches nothing makes none, nor who is where no air is. */
export class Noise {
  readonly rings: Ring[] = []
  private readonly was = { mode: 'stand', vx: 0, vy: 0, gait: 0 }
  private flameS = 0

  constructor(private readonly space: Space) {}

  /* `faults`: whether there is air, and whether his flame burns. `mute`: he is hidden, or held. */
  step(dt: number, walker: Walker, faults: Faults | null, mute: boolean): void {
    const { body, gait, middle } = walker
    for (const k of this.rings) {
      k.t += dt
    }
    while (this.rings.length > 0 && this.rings[0].t > this.rings[0].reach / NOISE.runs + NOISE.stays) {
      this.rings.shift()
    }
    const { was } = this
    const airless = faults !== null && faults.harms.airless(walker) !== null
    const fast = Math.hypot(was.vx, was.vy)
    if (!mute && !airless) {
      const flame = faults?.torch.flame ?? null
      this.flameS = flame === null ? 0 : this.flameS - dt
      if (flame !== null && this.flameS <= 0) {
        this.flameS = NOISE.everyS
        this.makes(flame, NOISE.flame)
      }
      if (body.mode === 'stand' && was.mode === 'air') {
        this.makes({ x: body.x, y: body.y }, clamp(NOISE.land + (fast - NOISE.from) * NOISE.perSpeed, NOISE.step, NOISE.most))
      } else if (body.mode === 'stand' && Math.floor(gait / NOISE.stride) !== Math.floor(was.gait / NOISE.stride)) {
        this.makes({ x: body.x, y: body.y }, NOISE.step)
      } else if (was.mode === 'air' && fast > NOISE.from && (body.vx * was.vx < 0 || body.vy * was.vy < 0 || body.mode === 'hold') && Math.hypot(body.vx - was.vx, body.vy - was.vy) > NOISE.from) {
        this.makes(middle, clamp(NOISE.bump + (fast - NOISE.from) * NOISE.perSpeed, NOISE.step, NOISE.most))
      }
    }
    Object.assign(was, { mode: body.mode, vx: body.vx, vy: body.vy, gait })
  }

  /* So far it has to run to get there. */
  far({ x, y }: Spot, to: Spot): number {
    return this.space.far(x, y, to.x, to.y)
  }

  makes({ x, y }: Spot, reach: number, glass = false): void {
    this.rings.push({ x, y, reach, t: 0, heard: false, glass })
  }

  /* What comes to an ear just now, the nearest of it; each is heard once. */
  hears(ear: Spot): Ring | null {
    let best: Ring | null = null
    for (const k of this.rings) {
      const d = this.far(k, ear)
      if (!k.heard && d <= k.reach && k.t * NOISE.runs >= d) {
        k.heard = true
        best = best === null || d < this.far(best, ear) ? k : best
      }
    }
    return best
  }
}
