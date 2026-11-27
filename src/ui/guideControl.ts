import { loadGuideManifest } from './guideManifest'
import { GuidePanel } from './guidePanel'
import { placeGuide } from './guidePlace'
import { GUIDES, isGuideId, type GuideId } from './guides'
import { showElementTip, type TipLayer } from './tooltip'

/* The guide control (LB-124 guides): one listener set on #ui answers every [?] (click, tip), and the / key opens the guide of the window under the pointer or holding focus. The panel is built on the first open and sits beside its window; it closes on Esc (through the Esc chain), a click outside, the same [?], or when its window hides. While the pointer or focus is in the panel, the step's live part of the real window is outlined. Nothing runs per frame. */

export interface GuideHelp {
  readonly isOpen: boolean
  close(): void
}

const HOSTS = [...new Set(Object.values(GUIDES).map((g) => g.host))].join(', ')

function shown(node: Element): boolean {
  return node.getClientRects().length > 0
}

function firstShown(root: ParentNode, selector: string): HTMLElement | null {
  for (const node of root.querySelectorAll<HTMLElement>(selector)) {
    if (shown(node)) {
      return node
    }
  }
  return null
}

export class GuideControl {
  private panel: GuidePanel | null = null
  private openId: GuideId | null = null
  private host: HTMLElement | null = null
  private opener: HTMLElement | null = null
  private outlined: HTMLElement[] = []
  private watcher: ResizeObserver | null = null

  private readonly onPointerDown = (event: PointerEvent): void => {
    const target = event.target
    if (!(target instanceof Element) || this.panel === null) {
      return
    }
    if (!this.panel.root.contains(target) && target.closest('[data-guide]') === null) {
      this.close(false)
    }
  }

  private readonly onResize = (): void => {
    this.place()
  }

  constructor(
    private readonly ui: HTMLElement,
    private readonly tips: TipLayer,
    private readonly help: GuideHelp,
  ) {
    ui.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-guide]') : null
      if (button !== null && isGuideId(button.dataset.guide)) {
        event.preventDefault()
        this.toggleFrom(button, button.dataset.guide)
      }
    })
    const tipOf = (event: Event): HTMLElement | null => (event.target instanceof Element ? event.target.closest<HTMLElement>('.guide-btn') : null)
    ui.addEventListener('pointerover', (event) => {
      const button = tipOf(event)
      if (button !== null) {
        showElementTip(tips, button)
      }
    })
    ui.addEventListener('pointerout', (event) => {
      const button = tipOf(event)
      if (button !== null && !(event.relatedTarget instanceof Node && button.contains(event.relatedTarget))) {
        tips.hide(button)
      }
    })
    ui.addEventListener('focusin', (event) => {
      const button = tipOf(event)
      if (button !== null && button.matches(':focus-visible')) {
        showElementTip(tips, button)
      }
    })
    ui.addEventListener('focusout', (event) => {
      const button = tipOf(event)
      if (button !== null) {
        tips.hide(button)
      }
    })
  }

  get isOpen(): boolean {
    return this.openId !== null
  }

  get current(): GuideId | null {
    return this.openId
  }

  /* The / key: the guide of the focused or hovered window; false when there is none (the caller opens Help, the index). */
  fromKey(): boolean {
    const focused = document.activeElement instanceof HTMLElement && this.ui.contains(document.activeElement) ? document.activeElement : null
    if (this.panel !== null && this.openId !== null && focused !== null && this.panel.root.contains(focused)) {
      this.close()
      return true
    }
    const hovered = [...document.querySelectorAll<HTMLElement>(':hover')].pop() ?? null
    for (const from of [focused, hovered]) {
      const host = from?.closest<HTMLElement>(HOSTS) ?? null
      const button = host === null ? null : firstShown(host, '.guide-btn')
      if (button !== null && isGuideId(button.dataset.guide)) {
        this.toggleFrom(button, button.dataset.guide)
        return true
      }
    }
    return false
  }

  close(returnFocus = true): void {
    if (this.openId === null || this.panel === null) {
      return
    }
    this.openId = null
    this.outline(null)
    this.panel.root.remove()
    this.watcher?.disconnect()
    this.watcher = null
    this.host = null
    document.removeEventListener('pointerdown', this.onPointerDown, true)
    window.removeEventListener('resize', this.onResize)
    const opener = this.opener
    this.opener = null
    if (returnFocus && opener !== null && opener.isConnected && shown(opener)) {
      opener.focus({ preventScroll: true })
    }
  }

  open(id: GuideId, from: HTMLElement | null = null): void {
    if (this.help.isOpen) {
      this.help.close()
    }
    const panel = this.ensurePanel()
    this.outline(null)
    this.openId = id
    this.opener = from !== null && from.classList.contains('guide-btn') ? from : null
    this.host = this.hostOf(id, from)
    panel.show(id, null)
    this.ui.append(panel.root)
    this.watch()
    document.addEventListener('pointerdown', this.onPointerDown, true)
    window.addEventListener('resize', this.onResize)
    this.place()
    panel.focusNext()
    void loadGuideManifest().then((manifest) => {
      if (this.openId === id && this.panel === panel) {
        panel.pictures(manifest)
        this.place()
      }
    })
  }

  private toggleFrom(button: HTMLElement, id: GuideId): void {
    this.tips.hide(button)
    if (this.openId === id && (this.opener === button || !button.classList.contains('guide-btn'))) {
      this.close()
      return
    }
    this.open(id, button)
  }

  private hostOf(id: GuideId, from: HTMLElement | null): HTMLElement | null {
    const own = from?.closest<HTMLElement>(GUIDES[id].host) ?? null
    if (own !== null && shown(own)) {
      return own
    }
    const button = firstShown(this.ui, `.guide-btn[data-guide="${id}"]`)
    return button?.closest<HTMLElement>(GUIDES[id].host) ?? null
  }

  private ensurePanel(): GuidePanel {
    this.panel ??= new GuidePanel(this.tips, {
      close: () => this.close(),
      stepped: () => {
        this.place()
        this.relive()
      },
      live: () => this.relive(),
    })
    return this.panel
  }

  private watch(): void {
    this.watcher?.disconnect()
    this.watcher = null
    const host = this.host
    if (host === null || typeof ResizeObserver === 'undefined') {
      return
    }
    this.watcher = new ResizeObserver(() => {
      if (!shown(host)) {
        this.close(false)
      } else {
        this.place()
      }
    })
    this.watcher.observe(host)
  }

  private place(): void {
    const panel = this.panel
    if (panel === null || this.openId === null) {
      return
    }
    const box = this.host?.getBoundingClientRect() ?? null
    const host = box === null ? null : { x: box.left, y: box.top, w: box.width, h: box.height }
    const at = placeGuide(host, { w: panel.root.offsetWidth, h: panel.root.offsetHeight }, { w: window.innerWidth, h: window.innerHeight })
    panel.root.style.left = `${at.x}px`
    panel.root.style.top = `${at.y}px`
    panel.root.dataset.side = at.side
  }

  private relive(): void {
    const panel = this.panel
    if (panel === null || this.openId === null || !panel.live || this.host === null) {
      this.outline(null)
      return
    }
    const step = GUIDES[this.openId].steps[panel.step]
    const root = step.page === true ? this.ui : this.host
    if (step.part === '') {
      this.outline(null)
    } else if (step.all === true) {
      this.outline([...root.querySelectorAll<HTMLElement>(step.part)].filter(shown))
    } else {
      this.outline(firstShown(root, step.part))
    }
  }

  private outline(nodes: HTMLElement | HTMLElement[] | null): void {
    const next = nodes === null ? [] : Array.isArray(nodes) ? nodes : [nodes]
    if (next.length === this.outlined.length && next.every((node, k) => node === this.outlined[k])) {
      return
    }
    for (const node of this.outlined) {
      node.classList.remove('guide-live', 'guide-live-run')
    }
    this.outlined = next
    for (const node of next) {
      node.classList.add('guide-live')
      node.classList.toggle('guide-live-run', next.length > 1)
    }
  }
}
