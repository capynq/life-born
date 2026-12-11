import { MAX_STEP_S, SIZE_EASE_S } from './galaxyForm.constants'
import { easeShare } from './galaxyFormTrack'

/* The far-band zoom (farZoomOf) eased in log space over wall time, so the stars' level of detail and the painted forms do not jump each time the tracker re-measures a galaxy's radius. Snaps on the first reading and whenever it appears or goes. */
export class FarZoomEase {
  private log = Number.NaN
  private lastRealTime = Number.NaN

  of(raw: number, realTime: number): number {
    const dt = Number.isNaN(this.lastRealTime) ? 0 : Math.min(MAX_STEP_S, Math.max(0, realTime - this.lastRealTime))
    this.lastRealTime = realTime
    if (raw <= 0) {
      this.log = Number.NaN
      return raw
    }
    const target = Math.log(raw)
    this.log = Number.isNaN(this.log) ? target : this.log + (target - this.log) * easeShare(dt, SIZE_EASE_S)
    return Math.exp(this.log)
  }
}
