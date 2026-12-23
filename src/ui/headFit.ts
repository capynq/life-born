import { FIT_LEVELS } from './headFit.constants'

/* Keeps a people's name whole in the head of its card: the row gives up words, level by level, until it fits. Measured when the row's box or `sig` (what stands in it) changes, never each tick. */
export class HeadFit {
  private sig = ''

  constructor(private readonly row: HTMLElement) {
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => requestAnimationFrame(() => this.measure())).observe(row)
    }
  }

  sync(sig: string): void {
    if (sig !== this.sig && this.measure()) {
      this.sig = sig
    }
  }

  private measure(): boolean {
    const { row } = this
    if (!(row.clientWidth > 0)) {
      return false
    }
    const head = row.closest<HTMLElement>('.card-head') ?? row
    for (const level of FIT_LEVELS) {
      head.dataset.fit = String(level)
      if (row.scrollWidth <= row.clientWidth) {
        break
      }
    }
    return true
  }
}
