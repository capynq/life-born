import { artBox, SPRITE_ART } from './artUnit'
import { EMBLEM_LARGE, EMBLEM_SMALL } from './civIcons'
import { element, setText } from './dom'
import { WatchArea, type AreaView } from './watchArea'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { guideButton } from './guideButton'
import { WatchEarlier } from './watchEarlier'
import type { EarlierPeople } from '../app/worldEarlier'
import { WorldLane, type LaneIcon } from './watchWorldLane'

/* The watch strip (LB-124 watch): a band above the dock while a civilisation is watched. Left, its emblem (click: frame them again), its name, its stage now and its star count with a tick for the last stars won or lost; middle, its stages as segments that fill, a thin area line of its star count inside the stage it is in, and each rare beat (a stage, a turning point, contact, a breakaway, a pattern, the end) as a pictogram at its place, in two rows so close ones never cover each other; right, Stop. A new pictogram slides in with a short glow, one at a time a few hundred ms apart in year order, so a batch heard in one frame still reads as a sequence; reduced motion shows them at once with no glow. Hover or focus gives three or four plain words; a click goes where it happened. A civ that broke apart shows its heirs' emblems (click: watch that one); after a hand-over the parent's grey emblem sits by the new one for a moment. */

export interface StripSegment {
  stage: number
  icon: string
  tip: string
  state: 'off' | 'on' | 'now'
  weight: number
  fill: number
  /* Its home world has a snapshot from this stage: a click looks back (LB-124 W4b). */
  look?: boolean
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

export interface StripHeir {
  civ: number
  emblem: string
  tip: string
}

/* One stage block's place on the track (0 to 1) and its years (NaN when unknown): the world lane places its pictures on the same axis. */
export interface StripAxis {
  stage: number
  left: number
  right: number
  from: number
  to: number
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
  area: AreaView | null
  count: { stars: number; delta: number; at: number } | null
  heirs: StripHeir[]
  from: { civ: number; emblem: string; tip: string } | null
  axis?: StripAxis[]
  /* The home world's lane (LB-124 W4b), null when the civ is not on the world the page watches. */
  lane?: LaneIcon[] | null
  /* The peoples before this one on its world, oldest first (LB-132 slice B); none for a first people. */
  earlier?: EarlierPeople[] | null
}

export interface StripHandlers {
  stop(): void
  frame(): void
  jump(mark: StripMark): void
  shown(at: number, mark: StripMark): void
  heir(civ: number): void
  look?(stage: number, at: HTMLElement): void
  lookYear?(key: string, at: HTMLElement): void
  lookEarlier?(civ: number, index: number, at: HTMLElement): void
}

interface MarkNode {
  button: HTMLButtonElement
  icon: HTMLSpanElement
  count: HTMLSpanElement
  mark: StripMark
  sig: string
  left: number
  lane: number
}

const REVEAL_MS = 320
const GLOW_MS = 1400
const TICK_MS = 1600
const PERCENT = 100
/* A rare pictogram's width with a gap, in CSS pixels at ui scale 1: closer than this, the next one takes the second row. */
const MARK_ROOM_PX = 24

export const WATCH_STARS_TIP = 'Stars they hold now; the arrow is the last stars won or lost'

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
  private readonly stars: HTMLSpanElement
  private readonly tally: HTMLSpanElement
  private readonly tick: HTMLSpanElement
  private readonly heirs: HTMLDivElement
  private readonly from: HTMLSpanElement
  private readonly area: WatchArea
  readonly world: WorldLane
  private readonly earlier: WatchEarlier
  private heirSig = ''
  private fromSig = ''
  private countAt = -1
  private tickTimer: ReturnType<typeof setTimeout> | null = null
  /* The track's width and the ui scale, read on a resize only. */
  private trackW = 600
  private scale = 1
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
    artBox(this.emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    this.emblem.type = 'button'
    this.emblem.dataset.tip = WATCH_FRAME_TIP
    this.emblem.setAttribute('aria-label', WATCH_FRAME_TIP)
    attachElementTip(tips, this.emblem)
    this.emblem.addEventListener('click', () => h.frame())
    const words = element('div', 'watch-words')
    this.name = element('b', 'watch-name')
    const stage = element('span', 'watch-stage')
    this.stageIcon = element('span', 'civ-icon')
    artBox(this.stageIcon, SPRITE_ART)
    this.stageText = element('span')
    stage.append(this.stageIcon, this.stageText)
    this.stars = element('span', 'watch-stars')
    this.tick = element('span', 'watch-tick')
    this.heirs = element('div', 'watch-heirs')
    this.heirs.hidden = true
    this.tally = element('span', 'watch-tally')
    this.tally.tabIndex = 0
    this.tally.dataset.tip = WATCH_STARS_TIP
    this.tally.setAttribute('role', 'img')
    attachElementTip(tips, this.tally)
    const tally = this.tally
    tally.append(this.stars, this.tick)
    words.append(this.name, stage, tally, this.heirs)
    this.from = element('span', 'watch-from civ-emblem')
    artBox(this.from, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    this.from.hidden = true
    this.from.tabIndex = 0
    this.from.setAttribute('role', 'img')
    attachElementTip(tips, this.from)
    head.append(this.from, this.emblem, words)
    this.track = element('div', 'watch-track')
    this.track.setAttribute('role', 'list')
    this.track.setAttribute('aria-label', 'What happened to them')
    this.segs = element('div', 'watch-segs')
    this.nowLine = element('div', 'watch-now')
    this.area = new WatchArea(tips)
    this.world = new WorldLane(tips, (key, at) => h.lookYear?.(key, at))
    this.earlier = new WatchEarlier(tips, (civ, index, at) => h.lookEarlier?.(civ, index, at))
    this.track.append(this.segs, this.area.node, this.nowLine, this.world.node)
    const stop = element('button', 'btn watch-stop', 'Stop')
    stop.type = 'button'
    stop.dataset.tip = WATCH_STOP_TIP
    stop.setAttribute('aria-label', WATCH_STOP_TIP)
    attachElementTip(tips, stop)
    stop.addEventListener('click', () => h.stop())
    this.root.append(this.earlier.node, head, this.track, stop, guideButton('watch', true))
    parent.append(this.root)
    if (typeof ResizeObserver !== 'undefined') {
      const sizes = new ResizeObserver(() => this.noteHeight())
      sizes.observe(this.root)
      sizes.observe(this.track)
    }
  }

  /* `--watch-h` on the parent lifts the hints and toasts above the strip; read on a resize, never per render (no forced layout). */
  private noteHeight(): void {
    if (this.root.hidden) {
      this.root.parentElement?.style.removeProperty('--watch-h')
    } else {
      this.root.parentElement?.style.setProperty('--watch-h', `${this.root.offsetHeight}px`)
      this.trackW = this.track.clientWidth || this.trackW
      const style = getComputedStyle(this.root)
      this.scale = Number.parseFloat(style.getPropertyValue('--ui-scale')) || 1
      this.area.fit(this.trackW, Number.parseFloat(style.getPropertyValue('--unit')) || 2)
    }
  }

  /* The track's width in CSS pixels and the UI scale, as last measured. */
  get trackSize(): { width: number; scale: number } {
    return { width: this.trackW, scale: this.scale }
  }

  hide(): void {
    if (this.root.hidden) {
      return
    }
    this.root.hidden = true
    this.root.classList.remove('is-leaving')
    this.civ = -1
    this.countAt = -1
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
      this.countAt = -1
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
    this.nowLine.style.setProperty('--at', view.now.toFixed(4))
    this.nowLine.hidden = view.ended
    this.renderCount(view.count)
    this.area.show(view.area)
    this.renderHeirs(view.heirs, view.from)
    this.renderMarks(view.marks, at)
    this.lanes()
    this.world.render(view.lane ?? null)
    this.earlier.render(view.earlier ?? null)
    this.track.classList.toggle('has-world', this.world.open)
  }

  private renderCount(count: StripView['count']): void {
    this.tally.hidden = count === null
    if (count === null) {
      return
    }
    setText(this.stars, `${count.stars}★`)
    this.tally.setAttribute('aria-label', `${WATCH_STARS_TIP}: ${count.stars}`)
    if (count.at === this.countAt) {
      return
    }
    const first = this.countAt < 0
    this.countAt = count.at
    if (first || count.delta === 0) {
      return
    }
    setText(this.tick, count.delta > 0 ? `▲${count.delta}` : `▼${-count.delta}`)
    this.tick.className = `watch-tick ${count.delta > 0 ? 'is-up' : 'is-down'}`
    if (this.tickTimer !== null) {
      clearTimeout(this.tickTimer)
    }
    this.tickTimer = setTimeout(() => {
      this.tick.className = 'watch-tick'
      this.tickTimer = null
    }, TICK_MS)
  }

  private renderHeirs(heirs: readonly StripHeir[], from: StripView['from']): void {
    const sig = heirs.map((h) => `${h.civ}${h.emblem}${h.tip}`).join('|')
    if (sig !== this.heirSig) {
      this.heirSig = sig
      this.heirs.hidden = heirs.length === 0
      this.heirs.replaceChildren(
        ...heirs.map((h) => {
          const b = element('button', 'watch-heir civ-emblem')
          artBox(b, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
          b.type = 'button'
          b.style.backgroundImage = h.emblem === '' ? '' : `url(${h.emblem})`
          b.dataset.tip = h.tip
          b.setAttribute('aria-label', h.tip)
          attachElementTip(this.tips, b)
          b.addEventListener('click', () => this.h.heir(h.civ))
          return b
        }),
      )
    }
    const fromSig = from === null ? '' : `${from.civ}|${from.emblem}`
    if (fromSig !== this.fromSig) {
      this.fromSig = fromSig
      this.from.hidden = from === null
      this.from.style.backgroundImage = from === null || from.emblem === '' ? '' : `url(${from.emblem})`
      this.from.dataset.tip = from?.tip ?? ''
      this.from.setAttribute('aria-label', from?.tip ?? '')
    }
  }

  /* Two rows of pictograms: each takes the top row unless the one before it there is closer than MARK_ROOM_PX, then the second row. */
  private lanes(): void {
    const room = MARK_ROOM_PX * this.scale
    const last = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY]
    for (const node of [...this.marks.values()].sort((a, b) => a.left - b.left || a.mark.key - b.mark.key)) {
      const x = node.left * this.trackW
      const pick = x - last[0] >= room ? 0 : x - last[1] >= room ? 1 : last[0] <= last[1] ? 0 : 1
      last[pick] = x
      if (node.lane !== pick) {
        node.lane = pick
        node.button.dataset.lane = String(pick)
      }
    }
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
    artBox(icon, SPRITE_ART)
    const count = element('span', 'watch-count')
    button.append(icon, count)
    attachElementTip(this.tips, button)
    const node: MarkNode = { button, icon, count, mark: m, sig: '', left: -1, lane: -1 }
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
