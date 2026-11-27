import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { guideButton } from './guideButton'

/* The watch strip (LB-124 watch): a band above the dock while a civilisation is watched. Left, its emblem (click: frame them again) and name with its stage now; middle, its stages as segments that fill, with each heard event as a pictogram at its year; right, Stop. A new pictogram slides in with a short glow, one at a time a few hundred ms apart in year order, so a batch heard in one frame still reads as a sequence; reduced motion shows them at once with no glow. Hover or focus gives three or four plain words; a click goes where it happened. */

export interface StripSegment {
  stage: number
  icon: string
  tip: string
  state: 'off' | 'on' | 'now'
  weight: number
  fill: number
}

export interface StripMark {
  key: number
  kind: string
  year: number
  rare: boolean
  icon: string
  tip: string
  count: number
  left: number
  heard: boolean
  place: unknown
  ask: boolean
  open: boolean
}

export interface StripView {
  civ: number
  name: string
  hue: string
  emblem: string
  ended: boolean
  stageIcon: string
  stageText: string
  segments: StripSegment[]
  marks: StripMark[]
  now: number
}

export interface StripHandlers {
  stop(): void
  frame(): void
  jump(mark: StripMark): void
  shown(at: number, mark: StripMark): void
}

interface MarkNode {
  button: HTMLButtonElement
  icon: HTMLSpanElement
  count: HTMLSpanElement
  mark: StripMark
  sig: string
  left: number
}

const REVEAL_MS = 320
const GLOW_MS = 1400
const PERCENT = 100

export const WATCH_STOP_TIP = 'Stop watching (W)'
export const WATCH_FRAME_TIP = 'Frame them again'

export class WatchStrip {
  readonly root: HTMLElement
  private readonly emblem: HTMLButtonElement
  private readonly name: HTMLElement
  private readonly stageIcon: HTMLSpanElement
  private readonly stageText: HTMLSpanElement
  private readonly track: HTMLDivElement
  private readonly segs: HTMLDivElement
  private readonly nowLine: HTMLDivElement
  private readonly marks = new Map<number, MarkNode>()
  private readonly queue: StripMark[] = []
  private segSig = ''
  private headSig = ''
  private civ = -1
  private revealAt = 0
  private still = false

  constructor(
    parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: StripHandlers,
  ) {
    this.root = element('section', 'panel watch-strip')
    this.root.setAttribute('aria-label', 'Watching a civilisation')
    this.root.hidden = true
    const head = element('div', 'watch-head')
    this.emblem = element('button', 'watch-emblem civ-emblem')
    this.emblem.type = 'button'
    this.emblem.dataset.tip = WATCH_FRAME_TIP
    this.emblem.setAttribute('aria-label', WATCH_FRAME_TIP)
    attachElementTip(tips, this.emblem)
    this.emblem.addEventListener('click', () => h.frame())
    const words = element('div', 'watch-words')
    this.name = element('b', 'watch-name')
    const stage = element('span', 'watch-stage')
    this.stageIcon = element('span', 'civ-icon')
    this.stageText = element('span')
    stage.append(this.stageIcon, this.stageText)
    words.append(this.name, stage)
    head.append(this.emblem, words)
    this.track = element('div', 'watch-track')
    this.track.setAttribute('role', 'list')
    this.track.setAttribute('aria-label', 'What happened to them')
    this.segs = element('div', 'watch-segs')
    this.nowLine = element('div', 'watch-now')
    this.track.append(this.segs, this.nowLine)
    const stop = element('button', 'btn watch-stop', 'Stop')
    stop.type = 'button'
    stop.dataset.tip = WATCH_STOP_TIP
    stop.setAttribute('aria-label', WATCH_STOP_TIP)
    attachElementTip(tips, stop)
    stop.addEventListener('click', () => h.stop())
    this.root.append(head, this.track, stop, guideButton('watch', true))
    parent.append(this.root)
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.noteHeight()).observe(this.root)
    }
  }

  /* `--watch-h` on the parent lifts the hints and toasts above the strip; read on a resize, never per render (no forced layout). */
  private noteHeight(): void {
    if (this.root.hidden) {
      this.root.parentElement?.style.removeProperty('--watch-h')
    } else {
      this.root.parentElement?.style.setProperty('--watch-h', `${this.root.offsetHeight}px`)
    }
  }

  hide(): void {
    if (this.root.hidden) {
      return
    }
    this.root.hidden = true
    this.root.classList.remove('is-leaving')
    this.civ = -1
    this.clearMarks()
    this.root.parentElement?.style.removeProperty('--watch-h')
  }

  /* The gentle exit: a short fade before `hide` (none under reduced motion). */
  fadeOut(): void {
    this.root.classList.add('is-leaving')
  }

  render(view: StripView, at: number, still: boolean): void {
    this.still = still
    this.root.classList.toggle('is-still', still)
    if (this.root.hidden) {
      this.root.hidden = false
      this.root.classList.remove('is-leaving')
      this.noteHeight()
    }
    if (view.civ !== this.civ) {
      this.civ = view.civ
      this.clearMarks()
      this.revealAt = 0
      for (const m of view.marks) {
        this.place(this.makeMark(m), m)
      }
    }
    this.root.style.setProperty('--civ-hue', view.hue)
    this.root.classList.toggle('is-ended', view.ended)
    const head = `${view.name}|${view.emblem}|${view.stageIcon}|${view.stageText}`
    if (head !== this.headSig) {
      this.headSig = head
      this.emblem.style.backgroundImage = view.emblem === '' ? '' : `url(${view.emblem})`
      setText(this.name, view.name)
      this.stageIcon.style.backgroundImage = view.stageIcon === '' ? '' : `url(${view.stageIcon})`
      setText(this.stageText, view.stageText)
    }
    this.renderSegments(view.segments)
    this.nowLine.style.left = `${(view.now * PERCENT).toFixed(2)}%`
    this.nowLine.hidden = view.ended
    this.renderMarks(view.marks, at)
  }

  private renderSegments(segments: readonly StripSegment[]): void {
    const sig = segments.map((s) => `${s.stage}${s.state}${s.weight}${s.icon}${s.tip}`).join('|')
    if (sig !== this.segSig) {
      this.segSig = sig
      this.segs.replaceChildren(
        ...segments.map((s) => {
          const seg = element('div', `watch-seg is-${s.state}`)
          seg.style.flexGrow = String(s.weight)
          const fill = element('div', 'watch-fill')
          const icon = element('span', 'civ-icon watch-seg-icon')
          icon.style.backgroundImage = `url(${s.icon})`
          icon.tabIndex = 0
          icon.setAttribute('role', 'img')
          icon.dataset.tip = s.tip
          icon.setAttribute('aria-label', s.tip)
          attachElementTip(this.tips, icon)
          seg.append(fill, icon)
          return seg
        }),
      )
    }
    segments.forEach((s, k) => {
      const fill = this.segs.children[k]?.firstElementChild as HTMLElement | null | undefined
      const width = `${(s.fill * PERCENT).toFixed(1)}%`
      if (fill !== null && fill !== undefined && fill.style.width !== width) {
        fill.style.width = width
      }
    })
  }

  private renderMarks(marks: readonly StripMark[], at: number): void {
    const live = new Set<number>()
    for (const m of marks) {
      live.add(m.key)
      const node = this.marks.get(m.key)
      if (node !== undefined) {
        this.place(node, m)
      } else if (!this.queue.some((q) => q.key === m.key)) {
        this.queue.push(m)
      }
    }
    for (const [key, node] of this.marks) {
      if (!live.has(key)) {
        node.button.remove()
        this.marks.delete(key)
      }
    }
    for (let k = this.queue.length - 1; k >= 0; k--) {
      if (!live.has(this.queue[k].key)) {
        this.queue.splice(k, 1)
      }
    }
    while (this.queue.length > 0 && (this.still || at >= this.revealAt)) {
      const next = this.queue.shift() as StripMark
      const fresh = marks.find((m) => m.key === next.key) ?? next
      const node = this.makeMark(fresh)
      this.place(node, fresh)
      this.h.shown(at, fresh)
      if (!this.still) {
        node.button.classList.add('is-new')
        setTimeout(() => node.button.classList.remove('is-new'), GLOW_MS)
        this.revealAt = at + REVEAL_MS
        break
      }
    }
  }

  private makeMark(m: StripMark): MarkNode {
    const button = element('button', 'watch-mark')
    button.type = 'button'
    button.setAttribute('role', 'listitem')
    const icon = element('span', 'civ-icon')
    const count = element('span', 'watch-count')
    button.append(icon, count)
    attachElementTip(this.tips, button)
    const node: MarkNode = { button, icon, count, mark: m, sig: '', left: -1 }
    button.addEventListener('click', () => this.h.jump(node.mark))
    this.track.append(button)
    this.marks.set(m.key, node)
    return node
  }

  private place(node: MarkNode, m: StripMark): void {
    node.mark = m
    const sig = `${m.icon}|${m.tip}|${m.count}|${m.year}|${m.heard ? 1 : 0}|${m.ask ? 1 : 0}|${m.open ? 1 : 0}`
    if (sig !== node.sig) {
      if (node.sig !== '' && !this.still && m.count > 1) {
        node.button.classList.remove('is-bump')
        void node.button.offsetWidth
        node.button.classList.add('is-bump')
      }
      node.sig = sig
      node.icon.style.backgroundImage = `url(${m.icon})`
      setText(node.count, m.count > 1 ? String(m.count) : '')
      node.count.hidden = m.count < 2
      node.button.classList.toggle('is-past', !m.heard)
      node.button.classList.toggle('is-ask', m.ask)
      node.button.classList.toggle('is-open', m.open)
      node.button.dataset.kind = m.kind
      node.button.dataset.year = String(m.year)
      node.button.classList.toggle('is-rare', m.rare)
      node.button.dataset.tip = m.tip
      node.button.setAttribute('aria-label', m.tip)
      refreshElementTip(this.tips, node.button)
    }
    if (Math.abs(node.left - m.left) > 0.0005) {
      node.left = m.left
      node.button.style.left = `${(m.left * PERCENT).toFixed(2)}%`
    }
  }

  private clearMarks(): void {
    for (const node of this.marks.values()) {
      node.button.remove()
    }
    this.marks.clear()
    this.queue.length = 0
  }
}
