import { TownGlow } from './townGlow'
import { stampTowns, type TownFrame } from './townStamp'
import type { TownSites } from './townSites'
import { TAKE_OVER } from './towns.constants'

/* The towns one globe shows. When they change, the new ones take over from the old light by light over some draws, so a town grows, or goes dark, without a jump; a town that stays the same shows no change. */
export class TownLights {
  /* Moves whenever the lights do. */
  stamp = 0
  readonly glow = new TownGlow()
  private now: TownSites | null = null
  private before: TownSites | null = null
  private world = Number.NaN
  private step = TAKE_OVER

  update(sites: TownSites | null, world: number): void {
    if (world !== this.world) {
      this.world = world
      this.now = sites
      this.step = TAKE_OVER
      this.stamp++
    } else if (this.step < TAKE_OVER) {
      this.step++
      this.stamp++
    } else if (sites !== this.now) {
      this.before = this.now
      this.now = sites
      this.step = 1
      this.stamp++
    }
  }

  draw(on: Omit<TownFrame, 'glow'>): void {
    const f = { ...on, glow: this.glow }
    this.glow.clear()
    const share = this.step / TAKE_OVER
    if (share < 1 && this.before !== null) {
      stampTowns(f, this.before, share, 1)
    }
    if (this.now !== null) {
      stampTowns(f, this.now, 0, share)
    }
  }
}
