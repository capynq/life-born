import type { FrameData } from '../../worker/protocol'
import type { Tempo } from '../start/tempo'

/* The years outside while she leaps. They are asked for once, to one exact year, and end there. */
export class Passage {
  readonly from: number
  readonly to: number

  constructor(clock: Pick<Tempo, 'sleep'>, year: number, years: number) {
    this.from = Math.ceil(year)
    this.to = this.from + years
    clock.sleep(this.to)
  }

  over(frame: Pick<FrameData, 'worldYear'> | null): boolean {
    return frame !== null && frame.worldYear >= this.to
  }
}
