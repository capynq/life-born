import type { Screen } from '../base/screen'
import { paintDark } from '../land/view/dark'
import type { StationLine } from '../station/line/stationLine'
import type { Lying } from '../station/loads/lying'
import type { Walker } from '../station/walk/walker'
import { Falling } from './fall'
import type { Hurts } from './hurts'

export interface AfloatOf {
  walker: Walker
  line: StationLine
  lying: Lying
  hurts: Hurts | null
  calm: boolean
  /* He is back in her. */
  done(): void
}

/* Him, hurt on a station: he goes down, what is on his cord stays where it is, and he wakes aboard. */
export class Afloat {
  private readonly falling: Falling

  constructor(private readonly of: AfloatOf) {
    of.walker.hurts = of.hurts
    if (of.hurts !== null) {
      of.hurts.calm = of.calm
    }
    this.falling = new Falling({ lies: () => undefined, wakes: () => this.wakes() })
  }

  /* One step of time; true while he can do nothing. `held`: something bears him just now, and that comes first. */
  step(dt: number, held: boolean): boolean {
    const { hurts, walker, line, lying } = this.of
    if (hurts?.down === true && !this.falling.on && !held) {
      walker.stop()
      walker.limp = true
      line.rest()
      lying.drops()
      this.falling.begin()
    }
    return this.falling.step(dt)
  }

  /* He lies there and can do nothing. */
  get lies(): boolean {
    return this.falling.on
  }

  private wakes(): void {
    this.of.walker.limp = false
    this.of.done()
  }

  paint(s: Screen): void {
    if (this.of.hurts !== null) {
      paintDark(s, this.falling.dark)
    }
  }
}
