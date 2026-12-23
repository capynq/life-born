import { artBox, SPRITE_ART } from './artUnit'
import { element, setText } from './dom'
import type { StripMark, StripSegment, StripView } from './lifeLine.types'
import { GLOW_MS, REVEAL_MS } from './lifeLine.constants'
import { LIFE_TEXT } from './lifeText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { WatchArea } from './watchArea'
import { WorldLane } from './watchWorldLane'

export interface LifeTrackHandlers {
  jump(mark: StripMark): void
  shown(at: number, mark: StripMark): void
  look?(stage: number, at: HTMLElement): void
  lookYear?(key: string, at: HTMLElement): void
}

interface MarkNode {
  button: HTMLButtonElement
  icon: HTMLSpanElement
  count: HTMLSpanElement
  mark: StripMark
  sig: string
  left: number
}

/* The life line itself (LB-124 watch, LB-135): the stages of the people watched as segments that fill, a thin area line of its star count inside the stage it is in, one row of pictograms above them, each rare beat (a stage, a turning point, contact, a breakaway, a pattern, the end) at its place, and one row below, what happened on its home world. A new pictogram slides in with a short glow, one at a time a few hundred ms apart in year order, so a batch heard in one frame still reads as a sequence; reduced motion shows them at once with no glow. Hover or focus gives three or four plain words; a click goes where it happened. */
export class LifeTrack {
  readonly root: HTMLDivElement
  private readonly segs: HTMLDivElement
  private readonly nowLine: HTMLDivElement
  private readonly area: WatchArea
  private readonly world: WorldLane
  /* The track's width and the ui scale, read on a resize only. */
  private wide = 600
  private scale = 1
  private readonly marks = new Map<number, MarkNode>()
  private readonly queue: StripMark[] = []
  private segSig = ''
  private civ = -1
  private revealAt = 0
  private still = false

  constructor(
    private readonly tips: TipLayer,
    private readonly h: LifeTrackHandlers,
  ) {
    this.root = element('div', 'watch-track')
    this.root.setAttribute('role', 'list')
    this.root.setAttribute('aria-label', LIFE_TEXT.track)
    this.segs = element('div', 'watch-segs')
    this.nowLine = element('div', 'watch-now')
    this.area = new WatchArea(tips)
    this.world = new WorldLane(tips, (key, at) => h.lookYear?.(key, at))
    this.root.append(this.segs, this.area.node, this.nowLine, this.world.node)
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => this.fit()).observe(this.root)
    }
  }

  private fit(): void {
    if (this.root.clientWidth === 0) {
      return
    }
    const style = getComputedStyle(this.root)
    this.wide = this.root.clientWidth
    this.scale = Number.parseFloat(style.getPropertyValue('--ui-scale')) || 1
    this.area.fit(this.wide, Number.parseFloat(style.getPropertyValue('--unit')) || 2)
  }

  /* In CSS pixels, as last measured. */
  get size(): { width: number; scale: number } {
    return { width: this.wide, scale: this.scale }
  }

  /* Whether the home world's row is shown. */
  get worldOpen(): boolean {
    return this.world.open
  }

  forget(): void {
    this.civ = -1
    this.clearMarks()
  }

  render(view: StripView, at: number, still: boolean): void {
    this.still = still
    if (view.civ !== this.civ) {
      this.civ = view.civ
      this.clearMarks()
      this.revealAt = 0
      for (const m of view.marks) {
        this.place(this.makeMark(m), m)
      }
    }
    this.renderSegments(view.segments)
    this.nowLine.style.setProperty('--at', view.now.toFixed(4))
    this.nowLine.hidden = view.ended
    this.area.show(view.area)
    this.renderMarks(view.marks, at)
    this.world.render(view.lane ?? null)
  }

  private renderSegments(segments: readonly StripSegment[]): void {
    const sig = segments.map((s) => `${s.stage}${s.state}${s.weight}${s.icon}${s.tip}${s.look === true ? 1 : 0}`).join('|')
    if (sig !== this.segSig) {
      this.segSig = sig
      const total = segments.reduce((sum, s) => sum + s.weight, 0) || 1
      let acc = 0
      this.segs.replaceChildren(
        ...segments.map((s) => {
          const seg = element('div', `watch-seg is-${s.state}${s.look === true ? ' is-look' : ''}`)
          seg.style.setProperty('--from', (acc / total).toFixed(4))
          acc += s.weight
          seg.style.setProperty('--to', (acc / total).toFixed(4))
          const fill = element('div', 'watch-fill')
          const icon = element('span', 'civ-icon watch-seg-icon')
          artBox(icon, SPRITE_ART)
          icon.style.backgroundImage = `url(${s.icon})`
          icon.tabIndex = 0
          icon.setAttribute('role', 'img')
          const tip = s.look === true ? `${s.tip}: click to look back at their world` : s.tip
          icon.dataset.tip = tip
          icon.setAttribute('aria-label', tip)
          attachElementTip(this.tips, icon)
          if (s.look === true) {
            seg.addEventListener('click', () => this.h.look?.(s.stage, seg))
            icon.addEventListener('keydown', (event) => {
              if (event.key === 'Enter') {
                this.h.look?.(s.stage, seg)
              }
            })
          }
          seg.append(fill, icon)
          return seg
        }),
      )
    }
    segments.forEach((s, k) => {
      const fill = this.segs.children[k]?.firstElementChild as HTMLElement | null | undefined
      const width = `${(s.fill * 100).toFixed(1)}%`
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
    artBox(icon, SPRITE_ART)
    const count = element('span', 'watch-count')
    button.append(icon, count)
    attachElementTip(this.tips, button)
    const node: MarkNode = { button, icon, count, mark: m, sig: '', left: -1 }
    button.addEventListener('click', () => this.h.jump(node.mark))
    this.root.append(button)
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
      node.button.style.setProperty('--at', m.left.toFixed(4))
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
