import { element, setText } from './dom'
import { iconSvg } from './icons'
import type { SkipView } from '../app/firstLightSkip'

export const SKIP_LABEL = 'Skip'
export const SKIPPING_LABEL = 'Skipping to first light…'

export class FirstLightSkipView {
  private readonly root: HTMLDivElement
  private readonly eta: HTMLSpanElement
  private readonly button: HTMLButtonElement
  private readonly label: HTMLSpanElement
  private readonly next: HTMLSpanElement

  constructor(parent: HTMLElement, onBegin: () => void) {
    this.root = element('div', 'dark-skip')
    this.root.hidden = true
    this.eta = element('span', 'dark-skip-eta')
    this.button = element('button', 'dark-skip-btn')
    this.label = element('span', '', SKIP_LABEL)
    this.next = element('span', 'dark-skip-next')
    this.next.setAttribute('aria-hidden', 'true')
    this.next.innerHTML = iconSvg('next')
    this.button.append(this.label, this.next)
    this.button.type = 'button'
    this.button.addEventListener('click', () => {
      onBegin()
    })
    this.root.append(this.eta, this.button)
    parent.append(this.root)
  }

  show(view: SkipView): void {
    this.root.hidden = !view.visible
    if (!view.visible) {
      return
    }
    this.eta.hidden = view.skipping
    setText(this.eta, view.eta)
    setText(this.label, view.skipping ? SKIPPING_LABEL : SKIP_LABEL)
    this.next.hidden = view.skipping
    this.button.disabled = view.skipping
  }
}
