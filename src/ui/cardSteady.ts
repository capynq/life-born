/* Keeps the card still under the pointer (LB-127, the hand's landing): while the pointer is on the card, a part that would shrink or vanish keeps the height it had, and the line a power may bring (the impact line) holds its place from the moment Do it is pressed, so the buttons, the strip, Following and More stay where they were. When the pointer leaves, every hold lets go and the card takes its natural height. */

export class CardSteady {
  private on = false
  private busy = false
  private readonly held = new Set<HTMLElement>()

  constructor(
    root: HTMLElement,
    private readonly parts: readonly HTMLElement[],
    private readonly coming: readonly HTMLElement[],
  ) {
    root.addEventListener('pointerenter', () => {
      this.on = true
      root.classList.add('is-steady')
      this.sync(this.busy)
    })
    root.addEventListener('pointerleave', () => {
      this.on = false
      root.classList.remove('is-steady')
      for (const node of this.held) {
        node.style.minHeight = ''
        delete node.dataset.held
      }
      this.held.clear()
    })
  }

  get active(): boolean {
    return this.on
  }

  /* Each tick: a part shown while the pointer is on the card keeps its place if it hides; while a power is on its way the parts it may bring are held in advance. */
  sync(busy: boolean): void {
    this.busy = busy
    if (!this.on) {
      return
    }
    for (const node of this.parts) {
      if (!node.hidden || (busy && this.coming.includes(node))) {
        this.keep(node)
      }
    }
  }

  /* Before a change that may shrink `node`: while the pointer is on the card it keeps at least the height it has now. */
  hold(node: HTMLElement): void {
    if (!this.on || node.hidden) {
      return
    }
    const h = node.getBoundingClientRect().height
    if (h > (Number.parseFloat(node.style.minHeight) || 0)) {
      node.style.minHeight = `${h}px`
    }
    this.held.add(node)
  }

  /* Lets `node` go back to its natural height while the pointer stays: the part it was held for has closed for good. It stays listed, so leaving the card still clears it. */
  release(node: HTMLElement): void {
    node.style.minHeight = ''
  }

  private keep(node: HTMLElement): void {
    if (node.dataset.held === undefined) {
      node.dataset.held = '1'
      this.held.add(node)
    }
  }
}
