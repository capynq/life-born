import type { KeyValueStorage } from '../../../ui/onboarding'
import type { Screen } from '../../base/screen'
import { MouseSwitch } from '../../dash/mouse/mouseSwitch'
import type { Input } from '../../flight/input'
import type { Lore } from '../../lore/lore'
import type { Over } from '../../play/loop'
import { AllKeys } from '../all/allKeys'
import type { Tells } from '../cue'
import { Hints } from '../hints'
import { Echo } from './echo'
import { Joins } from './joins'

/* All that is painted over a scene for his hands: the hints, and the answer to what he presses, which goes before them. */
export class Overlay implements Over {
  readonly hints: Hints
  readonly echo: Echo
  private readonly joins: Joins
  /* All keys in one place, for one who asks. */
  readonly all: AllKeys
  /* Where the settings can be kept. */
  readonly mouse: MouseSwitch | null

  /* `held`: told when the game is held for the page of keys, and when it goes on. */
  constructor(lore: Lore, private readonly input: Input, calm: boolean, store: KeyValueStorage | null = null, held?: (on: boolean) => void) {
    this.mouse = store === null ? null : new MouseSwitch(input, store)
    this.hints = new Hints(lore, input, calm)
    this.echo = new Echo(lore, input, calm)
    this.joins = new Joins(lore)
    this.all = new AllKeys(input, held)
  }

  get holds(): boolean {
    return this.all.open
  }

  first(dt: number): void {
    this.mouse?.step(dt)
    this.all.step(dt)
  }

  step(dt: number, scene: Tells): void {
    this.all.see(scene)
    this.hints.step(dt, scene)
    this.echo.step(dt, scene)
    this.joins.step(dt, scene.place ?? 'none', this.echo.lit, this.hints.cue, this.hints.offered)
    this.input.lapse(scene.place)
  }

  paint(s: Screen): void {
    const { hints, echo, joins } = this
    hints.paint(s, joins.lit(echo.lit), Math.max(echo.takes, this.all.share), joins.line)
    echo.paint(s)
    this.all.paint(s)
    this.mouse?.paint(s)
  }
}
