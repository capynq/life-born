import type { KeyValueStorage } from '../../../ui/onboarding'
import type { Screen } from '../../base/screen'
import { MouseSwitch } from '../../dash/mouse/mouseSwitch'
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
  /* Where the settings can be kept. */
  readonly mouse: MouseSwitch | null

  constructor(lore: Lore, private readonly input: Input, calm: boolean, store: KeyValueStorage | null = null) {
    this.mouse = store === null ? null : new MouseSwitch(input, store)
    this.hints = new Hints(lore, input, calm)
    this.echo = new Echo(lore, input, calm)
    this.joins = new Joins(lore)
  }

  first(dt: number): void {
    this.mouse?.step(dt)
  }

  step(dt: number, scene: Tells): void {
    this.hints.step(dt, scene)
    this.echo.step(dt, scene)
    this.joins.step(dt, scene.place ?? 'none', this.echo.lit, this.hints.cue, this.hints.offered)
    this.input.lapse(scene.place)
  }

  paint(s: Screen): void {
    const { hints, echo, joins } = this
    hints.paint(s, joins.lit(echo.lit), echo.takes, joins.line)
    echo.paint(s)
    this.mouse?.paint(s)
  }
}
