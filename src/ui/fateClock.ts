export class FateClock {
  private text: string | null = null

  constructor(private readonly root: HTMLElement) {
    this.root.hidden = true
    this.root.setAttribute('aria-live', 'off')
  }

  show(text: string | null): void {
    if (text === this.text) {
      return
    }
    this.text = text
    if (text === null) {
      this.root.hidden = true
      return
    }
    this.root.textContent = text
    this.root.hidden = false
  }
}
