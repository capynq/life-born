import { CARD_NEIGHBOURS, CARD_WIDTH } from './cardSpot.constants'

const px = (v: number): string => `${Math.round(v * 100) / 100}px`

/* Where the low card stands (LB-135): it takes the bottom bar's left and right edges, starts clear of the rail, picks its arrangement from the width that leaves, and tells the page how much of the screen's bottom it covers: to the style sheet as --card-lift and --more-lift (what stands on the bar stands on the card then), and to the view's centre through `onCover`. Measured when a box changes size, never each tick. */
export class CardSpot {
  /* CSS px the card takes above the bottom bar, its gap included; 0 when it is closed. */
  onCover: (cssPx: number) => void = () => {}
  private readonly observer: ResizeObserver | null
  private readonly seen = new Set<Element>()
  private covered = 0

  constructor(
    private readonly parent: HTMLElement,
    private readonly card: HTMLElement,
    more: HTMLElement,
  ) {
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => requestAnimationFrame(() => this.measure()))
    this.observer?.observe(card)
    this.observer?.observe(more)
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', () => this.measure())
    }
  }

  measure(): void {
    const [bar, rail] = CARD_NEIGHBOURS.map((selector) => this.boxOf(selector))
    if (bar !== null) {
      this.set('--bar-l', bar.left)
      this.set('--bar-r', bar.right)
    }
    this.set('--rail-r', rail === null ? 0 : rail.right)
    const card = this.front()
    const open = card.isConnected && card.getClientRects().length > 0
    if (open) {
      const scale = Number.parseFloat(getComputedStyle(this.parent).getPropertyValue('--ui-scale')) || 1
      const width = card.getBoundingClientRect().width / scale
      card.classList.toggle('is-narrow', width < CARD_WIDTH.narrow)
      card.classList.toggle('is-tight', width < CARD_WIDTH.tight)
    }
    const top = open ? card.getBoundingClientRect().top : 0
    const cover = open && bar !== null ? Math.max(0, bar.top - top) : 0
    this.set('--card-lift', cover)
    const more = this.shownOf('.card-more')
    this.set('--more-lift', open && more !== undefined ? top - more.getBoundingClientRect().top : 0)
    if (cover !== this.covered) {
      this.covered = cover
      this.onCover(cover)
    }
  }

  /* The card that shows: a people's can stand in the place of the selected body's. */
  private front(): HTMLElement {
    return this.shownOf('.card') ?? this.card
  }

  private shownOf(name: string): HTMLElement | undefined {
    const nodes = [...this.parent.querySelectorAll<HTMLElement>(`:scope > ${name}`)]
    for (const node of nodes) {
      if (!this.seen.has(node)) {
        this.seen.add(node)
        this.observer?.observe(node)
      }
    }
    return nodes.find((node) => node.getClientRects().length > 0)
  }

  private boxOf(selector: string): DOMRect | null {
    const node = this.parent.querySelector<HTMLElement>(`:scope > ${selector}`)
    if (node === null) {
      return null
    }
    if (!this.seen.has(node)) {
      this.seen.add(node)
      this.observer?.observe(node)
    }
    return node.getClientRects().length === 0 ? null : node.getBoundingClientRect()
  }

  private set(name: string, value: number): void {
    const text = px(value)
    if (this.parent.style.getPropertyValue(name) !== text) {
      this.parent.style.setProperty(name, text)
    }
  }
}
