import { loadGuideManifest } from './guideManifest'
import { GuidePanel } from './guidePanel'
import { placeGuide, type Rect } from './guidePlace'
import { GUIDES, isGuideId, type GuideId } from './guides'
import { showElementTip, type TipLayer } from './tooltip'

/* The guide control (LB-124 guides): one listener set on #ui answers every [?] (click, tip), and the / key opens the guide of the window under the pointer or holding focus. The panel is built on the first open and sits beside its window; it closes on Esc (through the Esc chain), a click outside, the same [?], or when its window hides. While the pointer or focus is in the panel, the step's live part of the real window is outlined. Nothing runs per frame. */

export interface GuideHelp {
  readonly isOpen: boolean
  close(): void
}

const HOSTS = [...new Set(Object.values(GUIDES).map((g) => g.host))].join(', ')
const LOOK_BACK = '.look-back'
/* The windows a guide must not cover besides its own: every guide host, the look-back window and the breadcrumb. */
const OTHERS = `${HOSTS}, ${LOOK_BACK}, .breadcrumb`
/* Room kept round a part scrolled into view, so its outline (2 px out, 2 px wide) is not clipped. */
const REVEAL_PX = 6
const PEOPLE_CARD = '.people-card'

function rectOf(node: Element): Rect {
  const b = node.getBoundingClientRect()
  return { x: b.left, y: b.top, w: b.width, h: b.height }
}

/* Scrolls the nearest scrolling box inside the window, not the page layer, so the part shows whole. */
function reveal(node: HTMLElement, host: HTMLElement): void {
  for (let box: HTMLElement | null = node.parentElement; box !== null && host.contains(box); box = box.parentElement) {
    const flow = getComputedStyle(box).overflowY
    if (box.scrollHeight > box.clientHeight + 1 && (flow === 'auto' || flow === 'scroll')) {
      const outer = box.getBoundingClientRect()
      const inner = node.getBoundingClientRect()
      const up = outer.top + REVEAL_PX - inner.top
      const down = inner.bottom - (outer.bottom - REVEAL_PX)
      if (up > 0) {
        box.scrollTop -= up
      } else if (down > 0) {
        box.scrollTop += Math.min(down, -up)
      }
      return
    }
  }
}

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

  /* The / key: the guide of the focused or hovered window (the Past guide for the look-back window, and for the people's card under it while it is open), else the Past guide while the look-back window is open; false when there is none (the caller opens Help, the index). */
  fromKey(): boolean {
    const focused = document.activeElement instanceof HTMLElement && this.ui.contains(document.activeElement) ? document.activeElement : null
    if (this.panel !== null && this.openId !== null && focused !== null && this.panel.root.contains(focused)) {
      this.close()
      return true
    }
    const hovered = [...document.querySelectorAll<HTMLElement>(':hover')].pop() ?? null
    for (const from of [focused, hovered]) {
      if (from?.closest(LOOK_BACK) != null || (from?.closest(PEOPLE_CARD) != null && firstShown(this.ui, LOOK_BACK) !== null)) {
        return this.openPast()
      }
      const host = from?.closest<HTMLElement>(HOSTS) ?? null
      const button = host === null ? null : firstShown(host, '.guide-btn')
      if (button !== null && isGuideId(button.dataset.guide)) {
        this.toggleFrom(button, button.dataset.guide)
        return true
      }
    }
    return firstShown(this.ui, LOOK_BACK) !== null && this.openPast()
  }

  /* The look-back window floats outside the card and has no [?] of its own: the guide of the look-back is its guide. */
  private openPast(): boolean {
    if (this.openId === 'past') {
      this.close()
    } else {
      this.open('past', firstShown(this.ui, '.guide-btn[data-guide="past"]'))
    }
    return true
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
    if (from === null || !panel.root.contains(from)) {
      this.opener = from !== null && from.classList.contains('guide-btn') ? from : null
    }
    this.host = this.hostOf(id, from)
    panel.show(id, null)
    this.ui.append(panel.root)
    this.watch()
    document.addEventListener('pointerdown', this.onPointerDown, true)
    window.addEventListener('resize', this.onResize)
    this.place()
    panel.focusNext()
    this.relive()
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
    return button?.closest<HTMLElement>(GUIDES[id].host) ?? firstShown(this.ui, GUIDES[id].host)
  }

  private ensurePanel(): GuidePanel {
    this.panel ??= new GuidePanel(this.tips, {
      close: () => this.close(),
      stepped: () => {
        this.relive()
        this.place()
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
    const own = this.host
    const host = own === null ? null : rectOf(own)
    const others = [...this.ui.querySelectorAll<HTMLElement>(OTHERS)].filter((node) => shown(node) && own !== null && !own.contains(node) && !node.contains(own) && !panel.root.contains(node))
    const away = this.targets().filter((node) => own === null || !own.contains(node))
    const avoid = [...others, ...away].map(rectOf)
    const at = placeGuide(host, { w: panel.root.offsetWidth, h: panel.root.offsetHeight }, { w: window.innerWidth, h: window.innerHeight }, avoid)
    panel.root.style.left = `${at.x}px`
    panel.root.style.top = `${at.y}px`
    panel.root.dataset.side = at.side
  }

  /* The live parts the current step names. */
  private targets(): HTMLElement[] {
    const panel = this.panel
    if (panel === null || this.openId === null || this.host === null) {
      return []
    }
    const step = GUIDES[this.openId].steps[panel.step]
    const root = step.page === true ? this.ui : this.host
    if (step.part === '') {
      return []
    }
    if (step.all === true) {
      return [...root.querySelectorAll<HTMLElement>(step.part)].filter(shown)
    }
    const one = firstShown(root, step.part)
    return one === null ? [] : [one]
  }

  private relive(): void {
    const panel = this.panel
    this.outline(panel === null || !panel.live ? [] : this.targets())
  }

  private outline(nodes: HTMLElement[] | null): void {
    const next = nodes ?? []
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
    if (next.length > 0 && this.host !== null) {
      reveal(next[0], this.host)
    }
  }
}
