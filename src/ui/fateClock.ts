export interface FateClockReading {
  text: string
  urgent: boolean
}

/* The countdown to the fate. The HUD line carries it while the end is far; once it is a game-minute away it moves to a bigger banner outside the HUD, which the idle tour's fade does not touch. */
export class FateClock {
  private text: string | null = null
  private urgent = false
  private readonly banner: HTMLElement | null

  constructor(
    private readonly root: HTMLElement,
    host?: HTMLElement,
  ) {
    this.root.hidden = true
    this.root.setAttribute('aria-live', 'off')
    this.banner = host === undefined ? null : this.makeBanner(host)
  }

  show(reading: FateClockReading | null): void {
    const text = reading === null ? null : reading.text
    const urgent = reading !== null && reading.urgent && this.banner !== null
    if (text === this.text && urgent === this.urgent) {
      return
    }
    this.text = text
    this.urgent = urgent
    this.root.hidden = text === null || urgent
    this.root.textContent = text ?? ''
    if (this.banner !== null) {
      this.banner.hidden = !urgent
      this.banner.textContent = urgent ? text : ''
    }
  }

  private makeBanner(host: HTMLElement): HTMLElement {
    const banner = document.createElement('div')
    banner.className = 'fate-countdown'
    banner.hidden = true
    banner.setAttribute('role', 'timer')
    banner.setAttribute('aria-live', 'off')
    host.append(banner)
    return banner
  }
}
