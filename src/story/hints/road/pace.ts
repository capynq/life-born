import type { Cue, Spot, Toward } from '../cue'
import { NEAR } from './road.constants'

export const AHEAD: Record<Toward, Spot> = { w: { x: 0, y: -1 }, a: { x: -1, y: 0 }, s: { x: 0, y: 1 }, d: { x: 1, y: 0 } }

/* How he goes, in cells a second, evened out over a few steps. Without a place he is taken to stand still. */
export class Pace {
  private at: Spot | null = null
  private x = 0
  private y = 0

  step(dt: number, at: Spot | null): void {
    const k = Math.min(1, dt * NEAR.evens)
    const by = (now: number, was: number | undefined): number => (was === undefined || dt <= 0 ? 0 : Math.max(-NEAR.most, Math.min(NEAR.most, (now - was) / dt)))
    this.x += (by(at?.x ?? 0, at === null ? undefined : this.at?.x) - this.x) * k
    this.y += (by(at?.y ?? 0, at === null ? undefined : this.at?.y) - this.y) * k
    this.at = at && { ...at }
  }

  get slow(): boolean {
    return Math.hypot(this.x, this.y) < NEAR.slow
  }

  /* He walks, and not the way a hint shows, nor nearer to its thing, which was so far `off` before. */
  leaves({ toward, off }: Cue, was: number | undefined): boolean {
    if (this.slow || (toward === undefined && off === undefined) || (off !== undefined && was !== undefined && off <= was)) {
      return false
    }
    return toward === undefined || this.x * AHEAD[toward].x + this.y * AHEAD[toward].y <= 0
  }
}
