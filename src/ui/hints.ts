import { element, iconButton, setText } from './dom'
import type { HintLine, KeyValueStorage } from './onboarding'
import { BEGIN_LINE, TIPS_OFF_LABEL } from './tips.constants'
import { attachElementTip, type TipLayer } from './tooltip'

export const TIPS_KEY = 'lifeborn.tips'
const OFF = 'off'
const ON = 'on'

/* The column of notices, whether the player wants tips, and the line that says how to begin. The toasts (toasts.ts) stand in the column too, over the tip; `extra` holds the way out of the dark ages, which is no tip and outlives them. */
export class Hints {
  readonly column: HTMLDivElement
  readonly extra: HTMLDivElement
  private readonly box: HTMLDivElement
  private readonly text: HTMLSpanElement
  private readonly start: HTMLDivElement
  private line: HintLine | null = null
  private quiet = false
  private held = false
  private wanted: boolean

  constructor(
    parent: HTMLElement,
    tips: TipLayer | null,
    private readonly storage: KeyValueStorage,
    private readonly onOff: () => void,
  ) {
    this.wanted = storage.get(TIPS_KEY) !== OFF
    this.text = element('span', 'hint-text')
    const close = iconButton('close', TIPS_OFF_LABEL, 'hint-close')
    close.dataset.tip = TIPS_OFF_LABEL
    if (tips !== null) {
      attachElementTip(tips, close)
    }
    close.addEventListener('click', () => this.turnOff())
    this.box = element('div', 'hint')
    this.box.append(this.text, close)
    this.extra = element('div', 'hint-extra')
    this.column = element('div', 'notices')
    this.column.append(this.box, this.extra)
    this.start = element('div', 'tour-line', BEGIN_LINE)
    this.start.hidden = true
    parent.append(this.column, this.start)
    this.render()
  }

  get on(): boolean {
    return this.wanted
  }

  turnOn(): void {
    this.want(true)
  }

  show(line: HintLine | null, quiet: boolean): void {
    this.line = line
    this.quiet = quiet
    this.render()
  }

  hold(on: boolean): void {
    this.held = on
    this.render()
  }

  begin(on: boolean): void {
    this.start.hidden = !on
  }

  private turnOff(): void {
    this.want(false)
    this.onOff()
  }

  private want(on: boolean): void {
    this.wanted = on
    this.storage.set(TIPS_KEY, on ? ON : OFF)
    this.render()
  }

  private render(): void {
    const aside = this.held || this.quiet
    this.extra.hidden = aside
    this.box.hidden = aside || !this.wanted || this.line === null
    if (this.line !== null) {
      setText(this.text, this.line.text)
    }
  }
}
