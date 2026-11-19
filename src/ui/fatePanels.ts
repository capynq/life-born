import type { Fate } from '../features/fate'
import { element } from './dom'
import { FATE_CHOICES, type FateEndView } from './fate'
import { attachElementTip, type TipLayer } from './tooltip'

export class FatePicker {
  private readonly root: HTMLDivElement
  private visible = true

  constructor(parent: HTMLElement, current: Fate, tips: TipLayer, onChoose: (fate: Fate) => void) {
    this.root = element('div', 'fate-picker')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', 'Fate of the universe')
    this.root.append(element('span', 'fate-label', 'Fate:'))
    FATE_CHOICES.forEach((choice, index) => {
      if (index > 0) {
        this.root.append(element('span', 'fate-sep', '·'))
      }
      const button = element('button', 'fate-option', choice.label)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(choice.fate === current))
      button.dataset.tip = choice.tip
      attachElementTip(tips, button)
      button.addEventListener('click', () => {
        if (choice.fate !== current) {
          onChoose(choice.fate)
        }
      })
      this.root.append(button)
    })
    parent.append(this.root)
  }

  setVisible(on: boolean): void {
    if (on === this.visible) {
      return
    }
    this.visible = on
    this.root.hidden = !on
  }
}

export function showFateEnd(parent: HTMLElement, view: FateEndView, stats: readonly string[], onAgain: () => void, onLookAround: () => void): HTMLElement {
  const scrim = element('div', 'welcome fate-end')
  const panel = element('div', 'panel welcome-panel')
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-label', view.title)
  const head = element('div', 'panel-head')
  head.append(element('div', 'title', view.title))
  const body = element('div', 'welcome-lines')
  body.append(element('p', 'welcome-line', view.line))
  for (const stat of stats) {
    body.append(element('p', 'welcome-line fate-stat', stat))
  }
  const actions = element('div', 'welcome-actions')
  const again = element('button', 'btn-text welcome-primary', view.again)
  again.type = 'button'
  const lookAround = element('button', 'btn-text', view.lookAround)
  lookAround.type = 'button'
  actions.append(again, lookAround)
  panel.append(head, body, actions)
  scrim.append(panel)
  parent.append(scrim)
  again.addEventListener('click', () => {
    onAgain()
  })
  lookAround.addEventListener('click', () => {
    scrim.remove()
    onLookAround()
  })
  again.focus({ preventScroll: true })
  return scrim
}
