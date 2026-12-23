import type { CivHoldView } from '../ui/clockDock'
import type { SpeedControl } from '../ui/speed'
import type { FrameData } from '../worker/protocol'
import { BANG_HOLD, BANG_HOLD_WORDS } from './bangHold.constants'
import type { CivHold } from './civHold'
import type { PaceControl } from './paceControl'

export interface BangHoldJoin {
  pace: Pick<PaceControl, 'attachHold' | 'sync'>
  client: { onFrame: ((frame: FrameData) => void) | null }
  speed: Pick<SpeedControl, 'attachStepBase'>
  controls: { onRelease(action: () => void): void }
  civ(): CivHold | null
}

/* The hold of the world's clock at its default rate while the Big Bang plays. It keeps the rules of the other holds: it shows on the clock's mark, and a pick made while held or a click on the mark lets go of it, here until the next universe. */
export class BangHold {
  private released = false
  private outlived = false
  private picksSeen = -1

  constructor(
    private readonly speed: Pick<SpeedControl, 'effective' | 'pickCount'>,
    private readonly playing: () => boolean,
  ) {}

  rate(): number | null {
    const { effective, pickCount } = this.speed
    if (this.released || this.outlived || !this.playing()) {
      this.picksSeen = -1
      return null
    }
    if (this.picksSeen >= 0 && pickCount !== this.picksSeen) {
      this.released = true
      return null
    }
    if (effective <= BANG_HOLD.rate) {
      this.picksSeen = -1
      return null
    }
    this.picksSeen = pickCount
    return BANG_HOLD.rate
  }

  /* Every frame of the world, drawn or not: a page out of sight draws none, so the world's own age ends the hold there. True when that lets go of a hold in force. */
  arrived(frame: Pick<FrameData, 'epoch' | 'epochTime'>): boolean {
    if (this.outlived || frame.epoch !== 'cosmos' || frame.epochTime < BANG_HOLD.untilS) {
      return false
    }
    const held = this.rate() !== null
    this.outlived = true
    return held
  }

  get view(): CivHoldView | null {
    const rate = this.rate()
    return rate === null ? null : { rate, ...BANG_HOLD_WORDS }
  }

  /* Puts it before the hold for the civilisation looked at on the clock's one hook, its mark and its steps. Called once that hold is there. */
  join(d: BangHoldJoin): void {
    d.pace.attachHold(() => this.rate() ?? d.civ()?.rate() ?? null, () => (this.rate() === null ? (d.civ()?.info ?? null) : null))
    d.speed.attachStepBase(() => this.rate() ?? d.civ()?.info?.rate ?? null)
    const before = d.client.onFrame
    d.client.onFrame = (frame) => {
      before?.(frame)
      if (this.arrived(frame)) {
        d.pace.sync()
      }
    }
    d.controls.onRelease(() => {
      if (this.rate() !== null) {
        this.released = true
      } else {
        d.civ()?.release()
      }
      d.pace.sync()
    })
  }
}
