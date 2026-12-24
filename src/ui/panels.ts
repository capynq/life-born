export const FLOATING_IDS = ['help', 'codex', 'log', 'settings', 'galaxies'] as const

export type FloatingId = (typeof FLOATING_IDS)[number]

export interface FloatingPanel {
  readonly isOpen: boolean
  /* Open as a small bar beside which the player plays on. */
  readonly folded?: boolean
  toggle(): unknown
  close(): void
}

export class FloatingPanels {
  constructor(
    private readonly panels: Record<FloatingId, FloatingPanel>,
    private readonly clearTips: () => void,
  ) {}

  /* Whether a window stands in the way of the play. */
  get anyOpen(): boolean {
    return FLOATING_IDS.some((id) => this.panels[id].isOpen && this.panels[id].folded !== true)
  }

  toggle(id: FloatingId): boolean {
    const panel = this.panels[id]
    this.clearTips()
    if (!panel.isOpen) {
      for (const other of FLOATING_IDS) {
        if (other !== id) {
          this.panels[other].close()
        }
      }
    }
    panel.toggle()
    return panel.isOpen
  }

  close(id: FloatingId): void {
    this.clearTips()
    this.panels[id].close()
  }
}

export class RunPause {
  private held = false

  constructor(
    private readonly running: () => boolean,
    private readonly flip: () => void,
  ) {}

  hold(): void {
    if (this.running()) {
      this.held = true
      this.flip()
    }
  }

  release(): void {
    if (this.held) {
      this.held = false
      this.flip()
    }
  }
}
