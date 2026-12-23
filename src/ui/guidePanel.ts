import { CLOSE_TIP } from './actions'
import { element, iconButton, setText } from './dom'
import { guideBase, type GuideManifest } from './guideManifest'
import { clampMark, frameSizeFor, frameView, type Rect, type Size } from './guidePlace'
import { guideLines } from './guideText'
import { GUIDES, type GuideId } from './guides'
import { iconSvg, type IconName } from './icons'
import { attachElementTip, type TipLayer } from './tooltip'

/* The guide panel (LB-124 guides): the guide's title, a picture frame that shows the window's real screenshot at its own size with one part outlined, one or two lines of words, and arrows and dots to step. Arrow keys, Home and End step while focus is inside; the dots and arrows are buttons. It draws only when it opens or steps. */

export const FRAME_MAX: Size = { w: 300, h: 196 }
/* The most a frame grows to hold a guide's largest highlight; the panel widens with it. */
export const FRAME_CAP: Size = { w: 600, h: 340 }

export interface GuidePanelHandlers {
  close(): void
  stepped(): void
  live(on: boolean): void
}

export class GuidePanel {
  readonly root: HTMLElement
  private readonly title: HTMLElement
  private readonly frame: HTMLDivElement
  private readonly shot: HTMLDivElement
  private readonly img: HTMLImageElement
  private readonly mark: HTMLDivElement
  private readonly words: HTMLDivElement
  private readonly prev: HTMLButtonElement
  private readonly next: HTMLButtonElement
  private readonly dots: HTMLDivElement
  private readonly count: HTMLSpanElement
  private readonly more: HTMLButtonElement
  private id: GuideId = 'hud'
  private at = 0
  private manifest: GuideManifest | null = null
  private hover = false
  private within = false

  constructor(tips: TipLayer, private readonly h: GuidePanelHandlers) {
    this.root = element('section', 'panel guide')
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-modal', 'false')
    this.root.setAttribute('aria-labelledby', 'guide-title')
    this.root.tabIndex = -1
    const head = element('div', 'card-head guide-head')
    const badge = element('span', 'guide-badge')
    badge.setAttribute('aria-hidden', 'true')
    badge.innerHTML = iconSvg('help')
    this.title = element('div', 'title')
    this.title.id = 'guide-title'
    const close = iconButton('close', CLOSE_TIP)
    close.dataset.tip = CLOSE_TIP
    attachElementTip(tips, close)
    close.addEventListener('click', () => h.close())
    head.append(badge, this.title, close)
    this.frame = element('div', 'guide-frame')
    this.shot = element('div', 'guide-shot')
    this.img = element('img', 'guide-img')
    this.img.alt = ''
    this.img.decoding = 'async'
    this.mark = element('div', 'guide-mark')
    this.shot.append(this.img, this.mark)
    this.frame.append(this.shot)
    this.words = element('div', 'guide-words')
    this.words.setAttribute('aria-live', 'polite')
    const nav = element('div', 'guide-nav')
    this.prev = this.navButton('back', 'Back', -1)
    this.next = this.navButton('next', 'Next', 1)
    this.dots = element('div', 'guide-dots')
    this.count = element('span', 'guide-count')
    nav.append(this.prev, this.dots, this.next, this.count)
    this.more = element('button', 'btn-text guide-more')
    this.more.type = 'button'
    this.root.append(head, this.frame, this.words, nav, this.more)
    this.root.addEventListener('keydown', (event) => this.onKey(event))
    this.root.addEventListener('pointerenter', () => this.setLive('hover', true))
    this.root.addEventListener('pointerleave', () => this.setLive('hover', false))
    this.root.addEventListener('focusin', () => this.setLive('within', true))
    this.root.addEventListener('focusout', (event) => {
      if (!(event.relatedTarget instanceof Node) || !this.root.contains(event.relatedTarget)) {
        this.setLive('within', false)
      }
    })
  }

  get guide(): GuideId {
    return this.id
  }

  get step(): number {
    return this.at
  }

  get live(): boolean {
    return this.hover || this.within
  }

  show(id: GuideId, manifest: GuideManifest | null): void {
    this.id = id
    this.at = 0
    this.manifest = manifest
    setText(this.title, GUIDES[id].title)
    const next = GUIDES[id].next
    this.more.hidden = next === undefined
    if (next !== undefined) {
      this.more.dataset.guide = next
      const icon = element('span', 'guide-more-next')
      icon.innerHTML = iconSvg('next')
      this.more.replaceChildren(element('span', '', `Next guide: ${GUIDES[next].title.charAt(0).toLowerCase()}${GUIDES[next].title.slice(1)}`), icon)
    }
    this.dots.replaceChildren(
      ...GUIDES[id].steps.map((_, k) => {
        const dot = element('button', 'guide-dot')
        dot.type = 'button'
        dot.setAttribute('aria-label', `Step ${k + 1}`)
        dot.addEventListener('click', () => this.go(k))
        return dot
      }),
    )
    this.render()
  }

  pictures(manifest: GuideManifest | null): void {
    this.manifest = manifest
    this.render()
  }

  focusNext(): void {
    this.next.focus({ preventScroll: true })
  }

  go(at: number): void {
    const last = GUIDES[this.id].steps.length - 1
    const next = Math.max(0, Math.min(last, at))
    if (next !== this.at) {
      this.at = next
      this.render()
      this.h.stepped()
    }
  }

  private render(): void {
    const steps = GUIDES[this.id].steps
    const step = steps[this.at]
    this.words.replaceChildren(...guideLines(step.key).map((line) => element('p', 'guide-line', line)))
    this.prev.disabled = this.at === 0
    this.next.disabled = this.at === steps.length - 1
    setText(this.count, `${this.at + 1} of ${steps.length}`)
    Array.from(this.dots.children).forEach((dot, k) => {
      dot.setAttribute('aria-current', k === this.at ? 'step' : 'false')
    })
    this.renderShot(step.key)
  }

  private renderShot(key: string): void {
    const m = this.manifest
    const shot = m?.steps[key]
    const size = shot === undefined ? undefined : m?.images[shot.img]
    if (m === null || shot === undefined || size === undefined) {
      this.frame.hidden = true
      return
    }
    this.frame.hidden = false
    const frame = this.frameOf(m)
    const mark: Rect | null = shot.mark === null ? null : { x: shot.mark[0], y: shot.mark[1], w: shot.mark[2], h: shot.mark[3] }
    const view = frameView(size, frame, mark)
    const base = guideBase()
    const src = `${base}${shot.img}.png`
    if (this.img.dataset.src !== src) {
      this.img.dataset.src = src
      this.img.src = src
      this.img.srcset = `${src} 1x, ${base}${shot.img}@2x.png 2x`
    }
    this.root.style.setProperty('--fw', `${frame.w}px`)
    this.root.style.setProperty('--fh', `${frame.h}px`)
    this.shot.style.setProperty('--iw', `${size.w}px`)
    this.shot.style.setProperty('--ih', `${size.h}px`)
    this.shot.style.setProperty('--vx', `${-view.x}px`)
    this.shot.style.setProperty('--vy', `${-view.y}px`)
    const shown = mark === null ? null : clampMark(mark, view)
    this.mark.hidden = shown === null
    if (shown !== null) {
      this.mark.style.left = `${shown.x}px`
      this.mark.style.top = `${shown.y}px`
      this.mark.style.width = `${shown.w}px`
      this.mark.style.height = `${shown.h}px`
    }
  }

  private frameOf(m: GuideManifest): Size {
    const images: Size[] = []
    const marks: (Rect | null)[] = []
    for (const step of GUIDES[this.id].steps) {
      const shot = m.steps[step.key]
      const size = m.images[shot?.img ?? '']
      if (shot !== undefined && size !== undefined) {
        images.push(size)
        marks.push(shot.mark === null ? null : { x: shot.mark[0], y: shot.mark[1], w: shot.mark[2], h: shot.mark[3] })
      }
    }
    return frameSizeFor(images, marks, FRAME_MAX, FRAME_CAP)
  }

  private navButton(icon: IconName, label: string, delta: number): HTMLButtonElement {
    const button = iconButton(icon, label, 'btn guide-step')
    button.addEventListener('click', () => this.go(this.at + delta))
    return button
  }

  private onKey(event: KeyboardEvent): void {
    const last = GUIDES[this.id].steps.length - 1
    const to = event.key === 'ArrowLeft' ? this.at - 1 : event.key === 'ArrowRight' ? this.at + 1 : event.key === 'Home' ? 0 : event.key === 'End' ? last : null
    if (to === null && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (to !== null) {
      this.go(to)
    }
  }

  private setLive(kind: 'hover' | 'within', on: boolean): void {
    const was = this.live
    if (kind === 'hover') {
      this.hover = on
    } else {
      this.within = on
    }
    if (this.live !== was) {
      this.h.live(this.live)
    }
  }
}
