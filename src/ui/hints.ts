import { element, setText } from './dom'
import type { HintLine } from './onboarding'

export class Hints {
  private readonly root: HTMLDivElement
  private readonly text: HTMLSpanElement
  private shown: string | null = null

  constructor(parent: HTMLElement, onSkip: () => void) {
    this.root = element('div', 'hint')
    this.root.hidden = true
    this.text = element('span', 'hint-text')
    const skip = element('button', 'hint-skip', 'skip tips')
    skip.type = 'button'
    skip.addEventListener('click', () => {
      onSkip()
    })
    this.root.append(this.text, skip)
    parent.append(this.root)
  }

  show(line: HintLine | null): void {
    const key = line === null ? null : `${line.prompt ? 'p' : 's'}${line.text}`
    if (key === this.shown) {
      return
    }
    this.shown = key
    if (line === null) {
      this.root.hidden = true
      return
    }
    setText(this.text, line.text)
    this.root.classList.toggle('hint-prompt', line.prompt)
    this.root.hidden = false
  }
}
