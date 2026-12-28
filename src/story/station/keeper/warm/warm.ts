import { smooth } from '../../../base/math'
import type { Spot } from '../../plans/plan'
import { GREETS } from '../keeper.constants'
import type { Does, Mind } from '../mind'

/* What it was about for his sake. */
const HUNTS: ReadonlySet<Does> = new Set(['listens', 'looks', 'after', 'bears', 'picks'])

/* How far its lantern is lifted, 0 to 1, so long after it began to greet. */
export const liftedAt = (s: number): number => smooth(0, GREETS.rises, s) * (1 - smooth(GREETS.s - GREETS.rises, GREETS.s, s))

/* He brought back the light of its house: it goes on with its chores in it, and greets him when he comes by. */
export class Warm {
  private restsS = 0
  private ready = true

  /* `him`: where he is, if he is in its room. */
  step(dt: number, mind: Mind, him: Spot | null): void {
    mind.sure = 0
    if (HUNTS.has(mind.does)) {
      mind.begins('round')
    }
    this.restsS = Math.max(0, this.restsS - dt)
    const off = him === null ? Infinity : Math.abs(him.x - mind.x)
    this.ready ||= this.restsS === 0 && off > GREETS.far
    if (him === null) {
      return
    }
    if (this.ready && off < GREETS.near && mind.does === 'round') {
      this.ready = false
      this.restsS = GREETS.rests
      mind.begins('greets')
    }
    if (mind.does === 'greets') {
      Object.assign(mind.last, { x: him.x, y: him.y })
    }
  }
}
