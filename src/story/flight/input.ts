const STEERS: ReadonlySet<string> = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'])

/* Keys and mouse as they are now; nothing is decided here. There is one for the page, and the scene that runs reads it. */
export class Input {
  mx = 0
  my = 0
  seen = false
  /* Steered with the mouse last, and not with the keys. */
  byMouse = true
  held = false
  /* The right button is down. */
  aim = false
  clicked = false
  /* Keys that went down since they were last taken. */
  private readonly fresh = new Set<string>()
  private readonly keys = new Set<string>()
  /* Keys that count only from their next press on. */
  private readonly stale = new Set<string>()

  constructor(canvas: HTMLElement, private readonly cell: () => number) {
    addEventListener('mousemove', this.at)
    canvas.addEventListener('mousedown', (e: MouseEvent) => {
      this.at(e)
      if (e.button === 0) {
        this.held = true
        this.clicked = true
      }
      this.aim ||= e.button === 2
    })
    addEventListener('mouseup', (e: MouseEvent) => {
      if (e.button === 0) {
        this.held = false
      }
      this.aim &&= e.button !== 2
    })
    addEventListener('contextmenu', (e) => e.preventDefault())
    addEventListener('keydown', this.press)
    addEventListener('keyup', (e: KeyboardEvent) => {
      this.keys.delete(e.code)
      this.stale.delete(e.code)
    })
    addEventListener('blur', () => {
      this.keys.clear()
      this.stale.clear()
      this.held = false
      this.aim = false
    })
  }

  down(first: string, second = first): number {
    return this.keys.has(first) || this.keys.has(second) ? 1 : 0
  }

  /* Whether this key went down since it was last asked for. */
  took(code: string): boolean {
    return this.fresh.delete(code)
  }

  /* Whether the picture was clicked since it was last asked. */
  click(): boolean {
    const was = this.clicked
    this.clicked = false
    return was
  }

  /* Nothing pressed for one scene reaches the next. */
  forget(): void {
    this.fresh.clear()
    this.clicked = false
  }

  /* What is held now does nothing until it is pressed anew. */
  letGo(): void {
    this.keys.forEach((code) => this.stale.add(code))
    this.keys.clear()
    this.forget()
  }

  private readonly at = (e: MouseEvent): void => {
    const x = e.clientX / this.cell()
    const y = e.clientY / this.cell()
    this.byMouse ||= Math.abs(x - this.mx) + Math.abs(y - this.my) > 1
    this.mx = x
    this.my = y
    this.seen = true
  }

  private readonly press = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey) {
      return
    }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) {
      e.preventDefault()
    }
    if (!e.repeat) {
      this.fresh.add(e.code)
      this.stale.delete(e.code)
    }
    if (this.stale.has(e.code)) {
      return
    }
    this.keys.add(e.code)
    this.byMouse &&= !STEERS.has(e.code)
  }
}
