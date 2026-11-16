import { element, setText } from './dom'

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

  show(text: string | null): void {
    if (text === this.shown) {
      return
    }
    this.shown = text
    if (text === null) {
      this.root.hidden = true
      return
    }
    setText(this.text, text)
    this.root.hidden = false
  }
}
