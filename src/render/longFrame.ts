import { LONG_FRAME_MS, LONG_FRAME_TIMES } from './longFrame.constants'

/* A flight follows the clock on the wall, so one frame that takes many times as long as those round it would throw the view ahead (LB-137). What such a frame has over is given back to the flight. A frame is measured against the longer of the two before it, so a machine that is slow all along loses nothing, and neither does one whose frames come short and long in turn. */
export class LongFrame {
  private last = 0
  private before = 0

  excess(elapsedMs: number): number {
    const most = Math.max(LONG_FRAME_MS, Math.max(this.last, this.before) * LONG_FRAME_TIMES)
    this.before = this.last
    this.last = elapsedMs
    return Math.max(0, elapsedMs - most)
  }
}
