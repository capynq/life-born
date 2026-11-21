import type { Fate } from '../features/fate'
import { element } from './dom'
import { FATE_CHOICES, type FateEndView } from './fate'
import { FATE_HEADING, FATE_NOTE, fatePromise } from './fatePromise'

export class FatePicker {
  private readonly root: HTMLDivElement
  private visible = true

  constructor(parent: HTMLElement, current: Fate, onChoose: (fate: Fate) => void) {
    this.root = element('div', 'fate-picker')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-labelledby', 'fate-heading')
    const chosen = FATE_CHOICES.find((choice) => choice.fate === current) ?? FATE_CHOICES[0]
    const options = element('div', 'fate-options')
    for (const choice of FATE_CHOICES) {
      const button = element('button', 'fate-option', choice.label)
      button.type = 'button'
      button.setAttribute('aria-pressed', String(choice.fate === current))
      button.addEventListener('click', () => {
        if (choice.fate !== current) {
          onChoose(choice.fate)
        }
      })
      options.append(button)
    }
    const heading = element('div', 'fate-heading', FATE_HEADING)
    heading.id = 'fate-heading'
    this.root.append(heading, options, element('p', 'fate-gloss', chosen.tip), element('p', 'fate-promise', fatePromise(chosen.fate)), element('p', 'fate-note', FATE_NOTE))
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
