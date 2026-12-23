import type { ProbeStats } from '../render/followProbe'
import type { FollowProbe } from './focus'

/* The dev probe that samples how steadily the camera follows (LB-15). */
export class FollowSampler {
  private sampling: FollowProbe | null = null

  get probe(): FollowProbe | null {
    return this.sampling
  }

  arm(wanted: number, mode: FollowProbe['mode'], from: number, resolve: (stats: ProbeStats) => void): void {
    this.sampling = { wanted, mode, from, samples: [], resolve }
  }

  end(): void {
    this.sampling = null
  }
}
