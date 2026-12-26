import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import type { Lore } from '../../lore/lore'
import type { Over } from '../../play/loop'
import type { Tells } from '../cue'
import { Hints } from '../hints'
import { Echo } from './echo'
import { Joins } from './joins'

/* All that is painted over a scene for his hands: the hints, and the answer to what he presses, which goes before them. */
export class Overlay implements Over {
  readonly hints: Hints
  readonly echo: Echo
  private readonly joins: Joins

  constructor(lore: Lore, input: Input, calm: boolean) {
    this.hints = new Hints(lore, input, calm)
    this.echo = new Echo(lore, input, calm)
    this.joins = new Joins(lore)
  }

  step(dt: number, scene: Tells): void {
    this.hints.step(dt, scene)
    this.echo.step(dt, scene)
    this.joins.step(dt, scene.place ?? 'none', this.echo.lit, this.hints.cue)
  }

  paint(s: Screen): void {
    const { hints, echo, joins } = this
    hints.paint(s, joins.lit(echo.lit), echo.takes, joins.line)
    echo.paint(s)
  }
}
