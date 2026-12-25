/* The suite has no DOM library: a stand-in element that keeps what is written to it, enough to build the HUD's civilisation parts, press their keys, follow the focus and read back the pictures they were given. A canvas's data URL names the pixels filled into it, so two different pictures never share one. */
export class StubElement {
  className = ''
  textContent = ''
  innerHTML = ''
  type = ''
  hidden = false
  disabled = false
  parentElement: StubElement | null = null
  /* The page's own root. */
  isPage = false
  width = 0
  height = 0
  offsetWidth = 10
  offsetHeight = 10
  offsetTop = 0
  offsetLeft = 0
  added: string[] = []
  readonly children: StubElement[] = []
  readonly dataset: Record<string, string> = {}
  readonly attributes: Record<string, string> = {}
  readonly style = { backgroundImage: '', transform: '', visibility: '', top: '', setProperty: (name: string, value: string): void => void (this.attributes[name] = value) }
  private readonly classes = new Set<string>()
  private drawn = ''
  private readonly heard: [string, (event: unknown) => void][] = []

  constructor(readonly tag = 'div') {}

  readonly classList = {
    add: (name: string): void => {
      this.added.push(name)
      this.classes.add(name)
    },
    remove: (name: string): void => void this.classes.delete(name),
    toggle: (name: string, on?: boolean): void => void (on === false ? this.classes.delete(name) : this.classes.add(name)),
    replace: (name: string, other: string): void => {
      this.classes.delete(name)
      this.classes.add(other)
    },
    contains: (name: string): boolean => this.classes.has(name),
  }

  get lastElementChild(): StubElement | undefined {
    return this.children[this.children.length - 1]
  }

  get isConnected(): boolean {
    return this.isPage || this.parentElement?.isConnected === true
  }

  get tagName(): string {
    return this.tag.toUpperCase()
  }

  append(...nodes: StubElement[]): void {
    for (const node of nodes) {
      if (node instanceof StubElement) {
        node.remove()
        node.parentElement = this
      }
      this.children.push(node)
    }
  }

  prepend(node: StubElement): void {
    node.remove()
    node.parentElement = this
    this.children.unshift(node)
  }

  replaceChildren(...nodes: StubElement[]): void {
    for (const child of [...this.children]) {
      if (child instanceof StubElement) {
        child.remove()
      }
    }
    this.children.length = 0
    this.append(...nodes)
  }

  /* A focused node that leaves the page takes the focus along, as a browser does. */
  remove(): void {
    const home = this.parentElement
    if (home === null) {
      return
    }
    const page = (globalThis as { document?: { activeElement?: unknown } }).document
    if (page !== undefined && this.contains(page.activeElement)) {
      page.activeElement = null
    }
    home.children.splice(home.children.indexOf(this), 1)
    this.parentElement = null
  }
  focus(): void {
    const page = (globalThis as { document?: { activeElement?: unknown } }).document
    if (page !== undefined && this.isConnected) {
      page.activeElement = this
    }
  }
  click(): void {
    if (!this.disabled) {
      this.heard.filter(([type]) => type === 'click').forEach(([, act]) => act({ target: this }))
    }
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }
  removeAttribute(name: string): void {
    delete this.attributes[name]
  }
  addEventListener(type?: string, act?: (event: unknown) => void): void {
    if (type !== undefined && act !== undefined) {
      this.heard.push([type, act])
    }
  }
  fire(type: string, event: object = {}): void {
    this.heard.filter(([name]) => name === type).forEach(([, act]) => act({ target: this, ...event }))
  }
  getBoundingClientRect(): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
    return { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }
  }
  closest(): null {
    return null
  }
  matches(): boolean {
    return false
  }
  contains(node?: unknown): boolean {
    return node === this || this.children.some((child) => child instanceof StubElement && child.contains(node))
  }
  querySelector(): null {
    return null
  }
  querySelectorAll(): StubElement[] {
    return []
  }

  after(...nodes: StubElement[]): void {
    const home = this.parentElement
    for (const node of nodes) {
      node.remove()
      home?.children.splice(home.children.indexOf(this) + 1, 0, node)
      node.parentElement = home
    }
  }

  get nextElementSibling(): StubElement | null {
    const row = this.parentElement?.children ?? []
    return row[row.indexOf(this) + 1] ?? null
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null
  }

  getContext(): { fillStyle: string; drawImage(): void; fillRect(x: number, y: number): void; clearRect(): void; createImageData(w: number, h: number): unknown; putImageData(image: { data: Uint8ClampedArray }): void } {
    const note = (text: string): void => void (this.drawn += text)
    const context = { fillStyle: '', drawImage: (): void => {}, fillRect: (x: number, y: number): void => note(`${x},${y}${context.fillStyle};`), clearRect: (): void => {}, createImageData: (w: number, h: number): unknown => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image: { data: Uint8ClampedArray }): void => void (this.drawn = String(Bun.hash(image.data))) }
    return context
  }

  toDataURL(): string {
    return `data:${this.drawn}`
  }

  find(match: (node: StubElement) => boolean): StubElement[] {
    return [...(match(this) ? [this] : []), ...this.children.flatMap((child) => (child instanceof StubElement ? child.find(match) : []))]
  }
}

/* What the page takes for a button. */
class StubButton {
  static [Symbol.hasInstance](node: unknown): boolean {
    return node instanceof StubElement && node.tag === 'button'
  }
}

export function withStubDom<T>(run: (root: StubElement) => T): T {
  const g = globalThis as { document?: unknown; HTMLElement?: unknown; HTMLButtonElement?: unknown }
  const held = g.document
  const heldClass = g.HTMLElement
  const heldButton = g.HTMLButtonElement
  g.HTMLElement = StubElement
  g.HTMLButtonElement = StubButton
  g.document = { createElement: (tag: string) => new StubElement(tag), createElementNS: (_: string, tag: string) => new StubElement(tag), querySelector: () => null, querySelectorAll: () => [], activeElement: null, body: null }
  try {
    const root = new StubElement()
    root.isPage = true
    return run(root)
  } finally {
    g.document = held
    g.HTMLElement = heldClass
    g.HTMLButtonElement = heldButton
  }
}
