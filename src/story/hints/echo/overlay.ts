import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import type { Lore } from '../../lore/lore'
import type { Over } from '../../play/loop'
import type { Tells } from '../cue'
import { Hints } from '../hints'
import { Echo } from './echo'

/* All that is painted over a scene for his hands: the hints, and the answer to what he presses, which goes before them. */
export class Overlay implements Over {
  readonly hints: Hints
  readonly echo: Echo

  constructor(lore: Lore, input: Input, calm: boolean) {
    this.hints = new Hints(lore, input, calm)
    this.echo = new Echo(lore, input, calm)
  }

  step(dt: number, scene: Tells): void {
    this.hints.step(dt, scene)
    this.echo.step(dt, scene)
  }

  paint(s: Screen): void {
    const { hints, echo } = this
    hints.paint(s, echo.lit, echo.takes)
    echo.paint(s)
  }
}
