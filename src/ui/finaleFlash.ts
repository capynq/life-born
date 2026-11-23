const STEP = 0.01
const WHITED_FROM = 0.5

/* The crunch's white-out: a full-screen veil over the canvas and under the panels, whose opacity the finale drives. */
export class FinaleFlash {
  private level = 0
  private readonly veil: HTMLElement

  constructor(private readonly host: HTMLElement) {
    this.veil = document.createElement('div')
    this.veil.className = 'finale-flash'
    host.prepend(this.veil)
  }

  set(level: number): void {
    const next = Math.round(Math.min(1, Math.max(0, level)) / STEP) * STEP
    if (next === this.level) {
      return
    }
    this.level = next
    this.veil.style.opacity = String(next)
    this.host.classList.toggle('is-whited', next >= WHITED_FROM)
  }
}
