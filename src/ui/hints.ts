import { element, setText } from './dom'
import type { HintLine } from './onboarding'

export class Hints {
  private readonly root: HTMLDivElement
  private readonly text: HTMLSpanElement
  private shown: string | null = null
  private line: HintLine | null = null
  private held = false
  readonly extra: HTMLDivElement

  constructor(private readonly parent: HTMLElement, onSkip: () => void) {
    this.root = element('div', 'hint')
    this.root.hidden = true
    this.text = element('span', 'hint-text')
    const skip = element('button', 'hint-skip', 'Skip tips')
    skip.type = 'button'
    skip.addEventListener('click', () => {
      onSkip()
    })
    const row = element('div', 'hint-row')
    row.append(this.text, skip)
    this.extra = element('div', 'hint-extra')
    this.root.append(row, this.extra)
    parent.append(this.root)
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.noteHeight()).observe(this.root)
    }
  }

  /* `--hint-h` on the parent lifts the toasts above the tip, whatever its height; read on a resize, never per render (no forced layout). */
  private noteHeight(): void {
    const height = this.root.offsetHeight
    if (height > 0) {
      this.parent.style.setProperty('--hint-h', `${height}px`)
    } else {
      this.parent.style.removeProperty('--hint-h')
    }
  }

  show(line: HintLine | null): void {
    this.line = line
    this.render()
  }

  hold(on: boolean): void {
    this.held = on
    this.render()
  }

  private render(): void {
    const line = this.held ? null : this.line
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
