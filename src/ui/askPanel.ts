import type { AskOption } from './civAsks'
import { element, setText } from './dom'
import { guideButton } from './guideButton'

export interface AskItemView {
  key: string
  civ: string
  title: string
  question: string
  options: readonly AskOption[]
  left: string
  /* The answer already sent (-1 for "let them decide"), or null. */
  sent: number | null
}

export interface AskPanelHandlers {
  choose(key: string, option: number): void
  show(key: string): void
  pick(key: string): void
  keysOff(): boolean
}

export const LET_THEM_DECIDE = 'Let them decide'
const LET_EFFECT = 'The clock runs on · they choose as if no one watched'
const SHOW_TIP = 'Fly to their home world'

function typing(target: EventTarget | null): boolean {
  const node = target as HTMLElement | null
  return node !== null && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.isContentEditable === true)
}

/* The ask panel (LB-9 C5, design 5): bottom centre over the dock, not modal. It shows the oldest open turning point of a saved world's civilisation: the civ, the turning point, one question, its answers with what each does and, where known, how often the civ picks it alone, "Let them decide", the years left and Show. Other open asks are listed below it, oldest first; clicking one brings it up. Keys 1 to 4 pick the answers in the order shown, the last number letting them decide. */
export class AskPanel {
  readonly root: HTMLDivElement
  private readonly head: HTMLDivElement
  private readonly left: HTMLSpanElement
  private readonly question: HTMLDivElement
  private readonly hint: HTMLDivElement
  private readonly answers: HTMLDivElement
  private readonly others: HTMLDivElement
  private signature = ''
  private current: AskItemView | null = null

  private readonly onKey = (event: KeyboardEvent): void => {
    const item = this.current
    if (item === null || item.sent !== null || event.ctrlKey || event.metaKey || event.altKey || typing(event.target) || this.handlers.keysOff()) {
      return
    }
    const n = Number.parseInt(event.key, 10)
    if (!Number.isInteger(n) || n < 1 || n > item.options.length + 1) {
      return
    }
    event.preventDefault()
    this.handlers.choose(item.key, n <= item.options.length ? item.options[n - 1].option : -1)
  }

  constructor(private readonly parent: HTMLElement, private readonly handlers: AskPanelHandlers) {
    this.root = element('div', 'panel ask-panel')
    this.root.hidden = true
    this.root.setAttribute('role', 'region')
    this.root.setAttribute('aria-label', 'Turning point')
    const top = element('div', 'ask-top')
    this.head = element('div', 'title ask-head')
    this.left = element('span', 'ask-left')
    const show = element('button', 'btn-text ask-show', 'Show')
    show.type = 'button'
    show.title = SHOW_TIP
    show.addEventListener('click', () => {
      if (this.current !== null) {
        this.handlers.show(this.current.key)
      }
    })
    top.append(this.head, this.left, show, guideButton('ask'))
    this.question = element('div', 'line ask-question')
    this.hint = element('div', 'line ask-hint')
    this.hint.hidden = true
    this.answers = element('div', 'ask-answers')
    this.others = element('div', 'ask-others')
    this.root.append(top, this.question, this.hint, this.answers, this.others)
    parent.append(this.root)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('resize', () => {
      if (this.shown) {
        this.measure()
      }
    })
  }

  private measure(): void {
    this.parent.style.setProperty('--ask-h', `${this.root.offsetHeight}px`)
  }

  get shown(): boolean {
    return !this.root.hidden
  }

  /* `items` oldest first; `current` is the one shown in full; `hint` is the how-to line until the first answer. Rebuilt only when an ask, an answer or the list changes; the years left and the hint update every call. While shown it sets `--ask-h` (its height, again on a resize) and `is-asking` on the parent: the toasts sit above it and the map tips stand aside. */
  render(items: readonly AskItemView[], current: AskItemView | null, hint?: string): void {
    this.current = current
    this.root.hidden = current === null
    if (current === null) {
      if (this.signature !== '') {
        this.signature = ''
        this.parent.style.removeProperty('--ask-h')
        this.parent.classList.remove('is-asking')
      }
      return
    }
    setText(this.left, current.left)
    setText(this.hint, hint ?? '')
    this.hint.hidden = hint === undefined || current.sent !== null
    const signature = `${current.key}|${current.sent}|${current.options.map((o) => o.label + o.effect + (o.alone ?? '')).join(',')}|${items.map((i) => i.key).join(',')}`
    if (signature !== this.signature) {
      this.signature = signature
      setText(this.head, `${current.title} · ${current.civ}`)
      setText(this.question, current.question)
      this.answers.replaceChildren(...this.answerNodes(current))
      this.others.replaceChildren(...items.filter((i) => i.key !== current.key).map((i) => this.otherNode(i)))
      this.others.hidden = items.length < 2
      this.parent.classList.add('is-asking')
      this.measure()
    }
    for (const node of this.others.children) {
      const key = (node as HTMLElement).dataset.key
      const item = items.find((i) => i.key === key)
      const left = node.querySelector('.ask-other-left')
      if (item !== undefined && left !== null) {
        setText(left as HTMLElement, item.left)
      }
    }
  }

  private answerNodes(item: AskItemView): HTMLElement[] {
    if (item.sent !== null) {
      const label = item.sent < 0 ? LET_THEM_DECIDE : item.options.find((o) => o.option === item.sent)?.label ?? ''
      return [element('div', 'line ask-sent', `Sent · ${label}`)]
    }
    const rows = item.options.map((o, k) => this.answerButton(k + 1, o.label, o.alone === undefined ? o.effect : `${o.effect} · alone ${o.alone}`, () => {
      this.handlers.choose(item.key, o.option)
    }))
    rows.push(this.answerButton(item.options.length + 1, LET_THEM_DECIDE, LET_EFFECT, () => {
      this.handlers.choose(item.key, -1)
    }))
    return rows
  }

  private answerButton(n: number, label: string, effect: string, act: () => void): HTMLButtonElement {
    const button = element('button', 'ask-answer')
    button.type = 'button'
    button.append(element('span', 'ask-key', String(n)), element('span', 'ask-label', label), element('span', 'ask-effect', effect))
    button.addEventListener('click', act)
    return button
  }

  private otherNode(item: AskItemView): HTMLButtonElement {
    const button = element('button', 'btn-text ask-other')
    button.type = 'button'
    button.dataset.key = item.key
    button.append(element('span', '', `${item.civ} · ${item.title} · `), element('span', 'ask-other-left', item.left))
    button.addEventListener('click', () => {
      this.handlers.pick(item.key)
    })
    return button
  }
}
