import { setText } from './dom'

const MORE_LABEL = 'More ▾'
const LESS_LABEL = 'Less ▴'

/* The card's More section: its rows stay out of the DOM while collapsed, so the card shows only the story. The choice is kept by the one card controller while the page is open. */
export class CardMore {
  private readonly toggle: HTMLButtonElement
  private readonly box: HTMLDivElement
  private open = false
  private visible = false

  constructor(toggle: HTMLButtonElement, box: HTMLDivElement) {
    this.toggle = toggle
    this.box = box
    this.toggle.addEventListener('click', () => {
      this.open = !this.open
      this.paint()
    })
    this.paint()
  }

  show(hasMore: boolean): void {
    this.visible = hasMore
    this.paint()
  }

  private paint(): void {
    this.toggle.hidden = !this.visible
    this.toggle.setAttribute('aria-expanded', String(this.open))
    setText(this.toggle, this.open ? LESS_LABEL : MORE_LABEL)
    if (this.visible && this.open) {
      if (this.box.previousElementSibling !== this.toggle) {
        this.toggle.after(this.box)
      }
    } else {
      this.box.remove()
    }
  }
}
