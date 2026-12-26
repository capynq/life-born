import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import type { Input } from '../../flight/input'
import { paintKey, roomOf } from '../../hints/keycap'
import { paintBack } from '../../hints/paintHints'
import { Letters } from '../../scan/letters'
import type { KeyValueStorage } from '../../../ui/onboarding'
import { loadSettings, mouseControlOf, updateSettings } from '../../../ui/settingsModel'
import { SWITCH, SWITCH_WORD } from './mouse.constants'

/* "Mouse control" as Story has it: a small drawn mouse that answers a click whatever the setting, dim and struck through while it is off. */
export class MouseSwitch {
  private readonly letters = new Letters()
  private readonly lit = new Soft(0, SWITCH.eager)
  private wide = 0

  constructor(private readonly input: Input, private readonly store: KeyValueStorage) {
    input.mouse = mouseControlOf(loadSettings(store))
  }

  /* Before the scene steps: a click on it is nobody else's. */
  step(dt: number): void {
    const { input } = this
    const over = input.seen && Math.abs(input.px - (this.wide - SWITCH.right)) <= SWITCH.half && Math.abs(input.py - SWITCH.top) <= SWITCH.half
    this.lit.step(over ? 1 : 0, dt)
    if (over && this.wide > 0 && input.tap()) {
      input.mouse = !input.mouse
      updateSettings(this.store, { mouseControl: input.mouse })
    }
  }

  paint(p: Screen): void {
    this.wide = p.w
    const on = this.input.mouse
    const x = p.w - SWITCH.right
    const a = (SWITCH.rest + (1 - SWITCH.rest) * this.lit.x) * (on ? 1 : SWITCH.off)
    const { w, h } = roomOf('left', 'small')
    const [left, top] = [Math.round(x - w / 2), Math.round(SWITCH.top - h / 2)]
    paintKey(p, 'left', 'small', { x: left, y: top, a, down: false })
    if (!on) {
      for (let k = -1; k <= w; k++) {
        p.set(left + k, top + h - Math.round((k / w) * h), 232, 238, 255, a)
      }
    }
    if (this.lit.x > 0.03) {
      const word = on ? SWITCH_WORD.on : SWITCH_WORD.off
      const long = this.letters.wide(word)
      const right = x - w / 2 - 6
      paintBack(p, right - long / 2, SWITCH.top - 1, long / 2 + 5, 9, this.lit.x)
      this.letters.paint(p, word, right - long, SWITCH.top - 6, [232, 238, 255], this.lit.x)
    }
  }
}
