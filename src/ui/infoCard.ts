import type { CardLines } from './describe'
import { element, iconButton, setText } from './dom'

export interface InfoCardHandlers {
  onFollow(): void
  onClose(): void
}

function setOptionalLine(node: HTMLDivElement, text: string | undefined): void {
  node.hidden = text === undefined
  setText(node, text ?? '')
}

export class InfoCard {
  private readonly parent: HTMLElement
  private readonly root: HTMLDivElement
  private readonly title: HTMLDivElement
  private readonly mass: HTMLDivElement
  private readonly speed: HTMLDivElement
  private readonly position: HTMLDivElement
  private readonly stage: HTMLDivElement
  private readonly age: HTMLDivElement
  private readonly life: HTMLDivElement
  private readonly remnant: HTMLDivElement
  private readonly status: HTMLDivElement
  private readonly followButton: HTMLButtonElement

  constructor(parent: HTMLElement, handlers: InfoCardHandlers) {
    this.parent = parent
    this.root = element('div', 'panel card')

    const head = element('div', 'card-head')
    this.title = element('div', 'title')
    const close = iconButton('close', 'Close (Esc)')
    close.addEventListener('click', () => {
      handlers.onClose()
    })
    head.append(this.title, close)

    this.mass = element('div', 'line')
    this.speed = element('div', 'line')
    this.position = element('div', 'line')
    this.stage = element('div', 'line')
    this.age = element('div', 'line')
    this.life = element('div', 'line')
    this.remnant = element('div', 'line')
    this.status = element('div', 'line flash')
    this.status.hidden = true

    this.followButton = element('button', 'btn-text', 'Follow')
    this.followButton.type = 'button'
    this.followButton.setAttribute('aria-pressed', 'false')
    this.followButton.addEventListener('click', () => {
      handlers.onFollow()
    })

    const actions = element('div', 'card-actions')
    actions.append(this.followButton)
    this.root.append(
      head,
      this.mass,
      this.speed,
      this.position,
      this.stage,
      this.age,
      this.life,
      this.remnant,
      this.status,
      actions,
    )
  }

  show(lines: CardLines | null, following: boolean, absorbed: boolean): void {
    if (!this.root.isConnected) {
      this.parent.append(this.root)
    }
    if (lines) {
      setText(this.title, lines.title)
      setText(this.mass, lines.mass)
      setText(this.speed, lines.speed)
      setText(this.position, lines.position)
      setText(this.age, lines.age)
      setOptionalLine(this.stage, lines.stage)
      setOptionalLine(this.life, lines.life)
      setOptionalLine(this.remnant, lines.remnant)
    }
    this.followButton.setAttribute('aria-pressed', String(following))
    this.followButton.classList.toggle('active', following)
    this.followButton.disabled = absorbed
    this.status.hidden = !absorbed
    setText(this.status, absorbed ? 'Absorbed' : '')
  }

  hide(): void {
    this.root.remove()
  }
}
