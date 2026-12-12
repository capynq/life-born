import { hostSystemId, hostsSystem } from '../systems'
import { indexOfId } from '../ui/selection'
import { SysTripsStore } from '../worker/sysTripsTables'
import type { FrameData } from '../worker/protocol'
import { IMPACT_SHOWN_ALPHA } from './impact.constants'

/* The one page owner of the watched system's trips (LB-133 sysTrips) and the one sender of `watchTrips`. The watched system is the selected star's while its system is at system zoom or deeper (the alpha at which planets are picked, as for the watched impacts), else none. Every frame is taken into the store as it arrives (the worker ships the table once per stamp, and a skipped frame must not lose it), so `attach` hooks the client's per-frame callback. */
export class TripWatch {
  readonly store = new SysTripsStore()
  private sent: number | null = null

  constructor(private readonly send: (sysId: number | null) => void) {}

  attach(client: { onFrame: ((frame: FrameData) => void) | null }): void {
    const before = client.onFrame
    client.onFrame = (frame) => {
      before?.(frame)
      this.store.take(frame)
    }
  }

  /* Once a frame: `star` is the selected star's body id when it hosts a system (else null). */
  step(frame: FrameData, star: number | null, systemAlpha: number): void {
    const at = star === null || systemAlpha < IMPACT_SHOWN_ALPHA ? -1 : indexOfId(frame.id, frame.count, star)
    const sysId = at >= 0 && hostsSystem(frame.kind[at], frame.sysId[at]) ? hostSystemId(frame, at) : null
    if (sysId !== this.sent) {
      this.sent = sysId
      this.send(sysId)
    }
  }
}
