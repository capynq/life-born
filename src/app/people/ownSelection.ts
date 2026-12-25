import type { SelectionControl } from '../selectionControl'

const RECENT_INPUT_MS = 400

/* Tells a selection the player made from one the page made itself (a flight to a people, a star that died). `mark` follows every change the page makes. */
export class OwnSelection {
  private key = ''
  private ownAt = 0
  private inputAt = Number.NEGATIVE_INFINITY

  constructor(
    private readonly selector: Pick<SelectionControl, 'snapshot'>,
    private readonly now: () => number,
  ) {
    if (typeof window !== 'undefined') {
      for (const type of ['pointerdown', 'keydown', 'wheel'] as const) {
        window.addEventListener(type, () => { this.inputAt = now() }, { capture: true, passive: true })
      }
    }
  }

  mark(): void {
    this.key = this.selectionKey()
    this.ownAt = this.now()
  }

  /* The player did something since the page's own last change. */
  get touched(): boolean {
    return this.inputAt > this.ownAt
  }

  /* True once when the player selected something else; any other change is taken as the new view. */
  changedByPlayer(): boolean {
    const key = this.selectionKey()
    if (key === this.key) {
      return false
    }
    this.key = key
    return this.touched && this.now() - this.inputAt < RECENT_INPUT_MS
  }

  private selectionKey(): string {
    const s = this.selector.snapshot()
    return `${s.star}|${s.planet}|${s.galaxy}`
  }
}
