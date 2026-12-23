import { element, iconButton, setText } from './dom'
import { CLOSE_TIP } from './actions'
import { NOTHING_TO_FLY_TO } from './storyList'
import {
  DEFAULT_FEED_FILTER,
  FEED_CAPACITY,
  FEED_FILTERS,
  FeedLog,
  TIER_MARK,
  WorldWatch,
  chronicleDrafts,
  galaxyDraft,
  refreshEntry,
  retextEntry,
  storyDraft,
  toastDraft,
  worldDraft,
  type FeedEntry,
  type FeedFilter,
  type FeedWorld,
  type WorldCandidateLike,
} from './feedPolicy'
import type { KeyValueStorage } from './onboarding'
import { pushRecords as pushRecordsTo, type PinnedRecord } from './recordPush'
import { ageAt, bangTime, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'

const NO_CLOCK: CosmicClock = { time: 0, epochTime: 0 }
import type { Message } from './messages'
import type { FeedRecord } from '../worker/feed'
import type { GalaxyEvent } from '../galaxies/tracker'
import type { ChronicleEntry } from '../galaxies/chronicle'
import type { BookChange } from '../names/book'
import { MetalFirsts, type MetalFrame } from './metalFirsts'

export const FEED_FILTER_KEY = 'lifeborn.feedFilter'
const REFRESH_MS = 1000
const PANEL_GAP = 12
const FADE_SLACK_PX = 2
const CHIP_LABEL: Record<FeedFilter, string> = { critical: 'Critical', notable: 'Notable+', all: 'All' }
const EMPTY_TEXT: Record<FeedFilter, string> = {
  critical: 'No critical events yet',
  notable: 'Nothing notable yet · the universe is young',
  all: 'Nothing yet',
}

interface RowView {
  readonly item: HTMLLIElement
  readonly button: HTMLButtonElement
  readonly time: HTMLSpanElement
  readonly mark: HTMLSpanElement
  readonly first: HTMLSpanElement
  readonly yours: HTMLSpanElement
  readonly text: HTMLSpanElement
  readonly gone: HTMLSpanElement
  entry: FeedEntry
}

export class EventFeed {
  readonly log = new FeedLog(FEED_CAPACITY, { lookOf: (subject) => this.world.lookOf?.(subject) })
  private readonly root: HTMLElement
  private readonly list: HTMLOListElement
  private readonly empty: HTMLElement
  private readonly chips = new Map<FeedFilter, HTMLButtonElement>()
  private readonly rows = new Map<number, RowView>()
  private readonly watch = new WorldWatch()
  private readonly metalFirsts = new MetalFirsts(this.log)
  private filter: FeedFilter
  private open = false
  private dirty = true
  private bang = Number.NaN
  private nextRefreshAt = Number.NEGATIVE_INFINITY
  private readonly anchor: HTMLElement | null

  constructor(
    parent: HTMLElement,
    private readonly store: KeyValueStorage,
    private readonly world: FeedWorld,
    private readonly onActivate: (entry: FeedEntry) => void,
  ) {
    const saved = store.get(FEED_FILTER_KEY)
    this.filter = FEED_FILTERS.find((f) => f === saved) ?? DEFAULT_FEED_FILTER

    this.root = element('section', 'panel feed')
    this.root.hidden = true
    this.root.setAttribute('aria-label', 'Dev log')

    const head = element('div', 'panel-head')
    head.append(element('span', 'title', 'Dev log'))
    const close = iconButton('close', CLOSE_TIP)
    close.title = CLOSE_TIP
    close.addEventListener('click', () => {
      this.setOpen(false)
    })
    head.append(close)

    const chipRow = element('div', 'feed-chips')
    for (const filter of FEED_FILTERS) {
      const chip = element('button', 'feed-chip', CHIP_LABEL[filter])
      chip.type = 'button'
      chip.addEventListener('click', () => {
        this.setFilter(filter)
      })
      this.chips.set(filter, chip)
      chipRow.append(chip)
    }

    this.list = element('ol', 'feed-list')
    this.list.addEventListener('scroll', () => {
      this.updateFade()
    })
    this.empty = element('div', 'feed-empty')
    this.root.append(head, chipRow, this.list, this.empty)
    parent.append(this.root)
    this.syncChips()
    this.anchor = parent.querySelector<HTMLElement>('.hud')
    this.place()
    if (this.anchor !== null && typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        this.place()
      }).observe(this.anchor)
    }
    window.addEventListener('resize', () => {
      this.place()
    })
  }

  private place(): void {
    this.updateFade()
    const narrow = window.matchMedia('(max-width: 520px)').matches
    if (narrow || this.anchor === null) {
      this.root.style.removeProperty('--feed-top')
      return
    }
    const scale = parseFloat(getComputedStyle(this.anchor).getPropertyValue('--ui-scale')) || 1
    this.root.style.setProperty('--feed-top', `${this.anchor.offsetTop + this.anchor.offsetHeight + PANEL_GAP * scale}px`)
  }

  get unread(): number {
    return this.log.unread
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): boolean {
    this.setOpen(!this.open)
    return this.open
  }

  close(): void {
    this.setOpen(false)
  }

  setOpen(open: boolean): void {
    this.open = open
    this.root.hidden = !open
    this.log.setOpen(open)
    if (open) {
      this.dirty = true
      this.render()
    }
  }

  setFilter(filter: FeedFilter): void {
    this.filter = filter
    this.store.set(FEED_FILTER_KEY, filter)
    this.syncChips()
    this.dirty = true
    this.render()
  }

  pushRecords(records: readonly FeedRecord[], saved: (record: FeedRecord) => boolean = () => false): PinnedRecord[] {
    const pinned = pushRecordsTo(this.log, this.world, records, saved)
    this.metalFirsts.noteBirths(records, this.world)
    if (records.length > 0) {
      this.dirty = true
    }
    return pinned
  }

  pushGalaxies(events: readonly GalaxyEvent[]): void {
    for (const e of events) {
      this.log.push(galaxyDraft(e, this.world))
    }
    if (events.length > 0) {
      this.dirty = true
    }
  }

  pushChronicle(entries: readonly ChronicleEntry[]): void {
    const drafts = chronicleDrafts(entries, this.world, this.log.hasPinned('firstMerger'))
    for (const draft of drafts) {
      this.log.push(draft)
    }
    if (drafts.length > 0) {
      this.dirty = true
    }
  }

  pushStory(change: BookChange, body: number | null): void {
    this.log.push(storyDraft(change, body))
    this.dirty = true
  }

  pushToast(message: Message): void {
    const draft = toastDraft(message, this.world.now())
    if (draft !== null) {
      this.log.push(draft)
      this.dirty = true
    }
  }

  noteMetals(frame: MetalFrame, at: number, rockySeed: number): void {
    if (this.metalFirsts.observe(frame, at, this.world, rockySeed)) {
      this.dirty = true
    }
  }

  tick(at: number, candidates: () => readonly WorldCandidateLike[]): void {
    if (at < this.nextRefreshAt) {
      return
    }
    this.nextRefreshAt = at + REFRESH_MS
    const bang = bangTime(this.clockNow())
    if (bang !== this.bang) {
      this.bang = bang
      this.dirty = true
    }
    this.place()
    for (const entry of this.log.entries) {
      if (retextEntry(entry, this.world)) {
        this.dirty = true
      }
      if (entry.gone || entry.subject.kind === 'none') {
        continue
      }
      const wasGone = entry.gone
      refreshEntry(entry, this.world)
      if (entry.gone !== wasGone) {
        this.dirty = true
      }
    }
    if (this.log.mergeRetexted()) {
      this.dirty = true
    }
    for (const c of this.watch.observe(candidates(), at)) {
      const body = this.world.bodyAt(c.id)
      if (body === undefined) {
        continue
      }
      this.log.push(worldDraft(this.world.planetName(c.id, c.bestIndex), body.sysId, c.bestIndex, body.x, body.y, this.world.now()))
      this.dirty = true
    }
    if (this.dirty) {
      this.render()
    }
  }

  private syncChips(): void {
    for (const [filter, chip] of this.chips) {
      chip.setAttribute('aria-pressed', String(filter === this.filter))
    }
  }

  private render(): void {
    if (!this.open) {
      return
    }
    const rows = this.log.visible(this.filter)
    const live = new Set(rows.map((entry) => entry.id))
    for (const [id, view] of this.rows) {
      if (!live.has(id)) {
        view.item.remove()
        this.rows.delete(id)
      }
    }
    rows.forEach((entry, index) => {
      const view = this.rowFor(entry)
      if (this.list.children[index] !== view.item) {
        const focused = document.activeElement
        this.list.insertBefore(view.item, this.list.children[index] ?? null)
        if (focused instanceof HTMLElement && view.item.contains(focused)) {
          focused.focus({ preventScroll: true })
        }
      }
    })
    setText(this.empty, EMPTY_TEXT[this.filter])
    this.empty.hidden = rows.length > 0
    this.dirty = false
    this.updateFade()
  }

  private rowFor(entry: FeedEntry): RowView {
    let view = this.rows.get(entry.id)
    if (view === undefined) {
      view = this.createRow(entry)
      this.rows.set(entry.id, view)
    }
    view.entry = entry
    this.paintRow(view)
    return view
  }

  private createRow(entry: FeedEntry): RowView {
    const item = element('li')
    const button = element('button', 'feed-row')
    button.type = 'button'
    const time = element('span', 'feed-time')
    const mark = element('span', 'feed-mark')
    const first = element('span', 'feed-first', 'First')
    const yours = element('span', 'feed-yours', 'Saved')
    const text = element('span', 'feed-text')
    const gone = element('span', 'feed-gone', '(gone)')
    button.append(time, mark, first, yours, text, gone)
    item.append(button)
    const view: RowView = { item, button, time, mark, first, yours, text, gone, entry }
    button.addEventListener('click', () => {
      this.onActivate(view.entry)
    })
    return view
  }

  private clockNow(): CosmicClock {
    return this.world.timeBase?.() ?? NO_CLOCK
  }

  private paintRow(view: RowView): void {
    const { entry } = view
    view.button.dataset.tier = entry.tier
    view.button.disabled = entry.subject.kind === 'none'
    view.button.title = view.button.disabled ? NOTHING_TO_FLY_TO : ''
    if (entry.gone) {
      view.button.dataset.gone = 'true'
    } else {
      delete view.button.dataset.gone
    }
    setText(view.time, formatYearsShort(yearsOf(ageAt(entry.time, this.clockNow()))))
    setText(view.mark, TIER_MARK[entry.tier])
    setText(view.text, entry.repeatKey !== undefined && entry.count > 1 ? `${entry.text} ×${entry.count}` : entry.text)
    const adopted = entry.adopted !== undefined
    view.first.hidden = entry.pinned !== true || adopted
    view.yours.hidden = !adopted
    if (adopted) {
      view.button.dataset.adopted = 'true'
    } else {
      delete view.button.dataset.adopted
    }
    view.gone.hidden = !entry.gone
  }

  private updateFade(): void {
    const more = this.list.scrollTop + this.list.clientHeight < this.list.scrollHeight - FADE_SLACK_PX
    this.root.dataset.more = String(more)
  }
}
