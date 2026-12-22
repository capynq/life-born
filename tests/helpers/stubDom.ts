/* The suite has no DOM library: a stand-in element that keeps what is written to it, enough to build the HUD's civilisation parts and read back the pictures they were given. A canvas's data URL names the pixels filled into it, so two different pictures never share one. */
export class StubElement {
  className = ''
  textContent = ''
  innerHTML = ''
  type = ''
  hidden = false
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

  constructor(readonly tag = 'div') {}

  readonly classList = {
    add: (name: string): void => {
      this.added.push(name)
      this.classes.add(name)
    },
    remove: (name: string): void => void this.classes.delete(name),
    toggle: (name: string, on?: boolean): void => void (on === false ? this.classes.delete(name) : this.classes.add(name)),
    contains: (name: string): boolean => this.classes.has(name),
  }

  get lastElementChild(): StubElement | undefined {
    return this.children[this.children.length - 1]
  }

  append(...nodes: StubElement[]): void {
    this.children.push(...nodes)
  }

  replaceChildren(...nodes: StubElement[]): void {
    this.children.length = 0
    this.children.push(...nodes)
  }

  remove(): void {}
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value
  }
  addEventListener(): void {}
  querySelector(): null {
    return null
  }
  querySelectorAll(): StubElement[] {
    return []
  }

  getContext(): { fillStyle: string; fillRect(x: number, y: number): void; clearRect(): void } {
    const note = (text: string): void => void (this.drawn += text)
    const context = { fillStyle: '', fillRect: (x: number, y: number): void => note(`${x},${y}${context.fillStyle};`), clearRect: (): void => {} }
    return context
  }

  toDataURL(): string {
    return `data:${this.drawn}`
  }

  find(match: (node: StubElement) => boolean): StubElement[] {
    return [...(match(this) ? [this] : []), ...this.children.flatMap((child) => child.find(match))]
  }
}

export function withStubDom<T>(run: (root: StubElement) => T): T {
  const g = globalThis as { document?: unknown }
  const held = g.document
  g.document = { createElement: (tag: string) => new StubElement(tag), createElementNS: (_: string, tag: string) => new StubElement(tag), querySelector: () => null, querySelectorAll: () => [] }
  try {
    return run(new StubElement())
  } finally {
    g.document = held
  }
}
