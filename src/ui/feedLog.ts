import { say } from './messages'
import { repeatKeyOf, folds, countsForBadge, lostSpanText, copyEntry } from './feedDraft'
import { PIN_TIER } from './feedRules'
import { FEED_CAPACITY, BURST_WINDOW, TIDAL_REPEAT_S, ADOPTED_KEEP, LOSS_WINDOW_S, REPEAT_WINDOW_S, TIER_RANK, burstText, passesFilter, highestTier } from './feedTypes'
import type { FeedFilter, BurstKey, FeedDraft, FeedEntry, FeedWorld, PinKey } from './feedTypes'
import { checkedLook, lookOfDraft, type StoryLook } from './scenes/look'

export interface FeedLogState {
  items: FeedEntry[]
  nextId: number
  seenKeys: string[]
  tidalNotableAt: [string, number][]
  unreadCount: number
  opened: boolean
}

export class FeedLog {
  private readonly items: FeedEntry[] = []
  private nextId = 1
  private readonly seenKeys = new Set<string>()
  private readonly tidalNotableAt = new Map<string, number>()
  private unreadCount = 0
  private opened = false

  constructor(private readonly capacity = FEED_CAPACITY, private readonly world: Pick<FeedWorld, 'lookOf'> = {}) {}

  get entries(): readonly FeedEntry[] {
    return this.items
  }

  get unread(): number {
    return this.unreadCount
  }

  exportState(): FeedLogState {
    return {
      items: this.items.map(copyEntry),
      nextId: this.nextId,
      seenKeys: [...this.seenKeys],
      tidalNotableAt: [...this.tidalNotableAt],
      unreadCount: this.unreadCount,
      opened: this.opened,
    }
  }

  importState(state: FeedLogState): void {
    this.items.splice(0, this.items.length, ...state.items.map((item) => (item.look === undefined ? copyEntry(item) : { ...copyEntry(item), look: checkedLook(item.look) })))
    this.nextId = state.nextId
    this.seenKeys.clear()
    for (const key of state.seenKeys) {
      this.seenKeys.add(key)
    }
    this.tidalNotableAt.clear()
    for (const [galaxy, time] of state.tidalNotableAt) {
      this.tidalNotableAt.set(galaxy, time)
    }
    this.unreadCount = state.unreadCount
    this.opened = state.opened
  }

  setOpen(open: boolean): void {
    this.opened = open
    if (open) {
      this.unreadCount = 0
    }
  }

  visible(filter: FeedFilter): FeedEntry[] {
    return this.items.filter((e) => e.pinned === true || e.adopted !== undefined || passesFilter(filter, e.tier)).reverse()
  }

  push(draft: FeedDraft): FeedEntry {
    if (draft.tidalGalaxy !== undefined) {
      draft = this.tidalTier(draft, draft.tidalGalaxy)
    }
    if (draft.firstKey !== undefined) {
      draft = { ...draft, tier: this.firstSeen(draft.firstKey) ? draft.tier : 'notable' }
    }
    let pinned = false
    if (draft.pin !== undefined && !this.firstSeen(`pin:${draft.pin}`)) {
      pinned = true
      draft = { ...draft, tier: PIN_TIER[draft.pin] ?? draft.tier }
    }
    if (draft.adopted !== undefined) {
      draft = { ...draft, tier: TIER_RANK[draft.tier] < TIER_RANK.notable ? 'notable' : draft.tier }
    }
    if (draft.burst !== undefined && !pinned && draft.adopted === undefined) {
      const merged = this.merge(draft, draft.burst)
      if (merged !== null) {
        return merged
      }
    }
    if (draft.group !== undefined && draft.adopted === undefined) {
      const grouped = this.mergeGroup(draft)
      if (grouped !== null) {
        return grouped
      }
    }
    const repeatKey = repeatKeyOf(draft)
    if (repeatKey !== undefined) {
      const repeated = this.mergeRepeat(draft, repeatKey)
      if (repeated !== null) {
        return repeated
      }
    }
    const look: StoryLook | undefined = pinned || draft.tier !== 'routine' ? lookOfDraft(draft, this.world) : draft.look
    const entry: FeedEntry = {
      ...draft,
      ...(look === undefined ? {} : { look }),
      subject: { ...draft.subject },
      id: this.nextId++,
      count: 1,
      gone: false,
      pinned,
      ...(repeatKey === undefined ? {} : { repeatKey }),
      lastX: draft.subject.kind === 'none' ? undefined : draft.x,
      lastY: draft.subject.kind === 'none' ? undefined : draft.y,
    }
    this.items.push(entry)
    if (!this.opened && countsForBadge(entry)) {
      this.unreadCount++
    }
    this.evict()
    return entry
  }

  private tidalTier(draft: FeedDraft, galaxy: string): FeedDraft {
    const last = this.tidalNotableAt.get(galaxy)
    if (last !== undefined && Math.abs(draft.time - last) < TIDAL_REPEAT_S) {
      return { ...draft, tier: 'routine' }
    }
    if (draft.tier === 'notable') {
      this.tidalNotableAt.set(galaxy, draft.time)
    }
    return draft
  }

  hasPinned(pin: PinKey): boolean {
    return this.seenKeys.has(`pin:${pin}`)
  }

  private firstSeen(key: string): boolean {
    if (this.seenKeys.has(key)) {
      return true
    }
    this.seenKeys.add(key)
    return false
  }

  private merge(draft: FeedDraft, burst: BurstKey): FeedEntry | null {
    const index = this.mergeTarget(draft, burst)
    if (index < 0) {
      return null
    }
    const prev = this.items[index]
    this.items.splice(index, 1)
    const count = prev.count + 1
    const hasSubject = draft.subject.kind !== 'none'
    const mixed = prev.mixed === true || draft.firstKey !== prev.firstKey
    const entry: FeedEntry = {
      ...prev,
      tier: TIER_RANK[draft.tier] > TIER_RANK[prev.tier] ? draft.tier : prev.tier,
      text: burstText(burst, count, mixed),
      time: draft.time,
      count,
      mixed,
      subject: { ...draft.subject },
      gone: false,
      lastX: hasSubject ? draft.x : prev.lastX,
      lastY: hasSubject ? draft.y : prev.lastY,
    }
    this.items.push(entry)
    return entry
  }

  private mergeGroup(draft: FeedDraft): FeedEntry | null {
    let index = -1
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].group === draft.group && this.items[i].adopted === undefined) {
        index = i
        break
      }
    }
    if (index < 0) {
      return null
    }
    const prev = this.items[index]
    const since = prev.since ?? prev.time
    if (draft.time - since > LOSS_WINDOW_S) {
      return null
    }
    this.items.splice(index, 1)
    const count = prev.count + 1
    const mixed = prev.mixed === true || draft.cause !== prev.cause
    const cause = mixed ? undefined : draft.cause
    const entry: FeedEntry = {
      ...prev,
      tier: highestTier(prev.tier, draft.tier),
      text: count >= 2 ? say('worldsLost', draft.groupLabel, count, lostSpanText(draft.time - since), cause).text : prev.text,
      time: draft.time,
      since,
      count,
      mixed,
      lastX: draft.x ?? prev.lastX,
      lastY: draft.y ?? prev.lastY,
    }
    this.items.push(entry)
    return entry
  }

  /* A central merge row that learned its galaxy after it was logged takes the repeat key it would have had, and joins the row of the same galaxy and text. */
  mergeRetexted(): boolean {
    let changed = false
    for (let i = 0; i < this.items.length; i++) {
      const entry = this.items[i]
      const key = entry.pin === 'centralMerge' && entry.repeatKey === undefined ? repeatKeyOf(entry) : undefined
      if (key === undefined) {
        continue
      }
      entry.repeatKey = key
      changed = true
      const other = entry.pinned === true || entry.adopted !== undefined ? -1 : this.items.findIndex((e, k) => k !== i && e.repeatKey === key && e.pinned !== true && e.adopted === undefined)
      if (other < 0) {
        continue
      }
      const [early, late] = other < i ? [other, i] : [i, other]
      const a = this.items[early]
      const b = this.items[late]
      const since = a.since ?? a.time
      if (b.time - since > REPEAT_WINDOW_S) {
        continue
      }
      this.items.splice(late, 1, { ...a, tier: highestTier(a.tier, b.tier), time: b.time, since, count: a.count + b.count })
      this.items.splice(early, 1)
      i = -1
    }
    return changed
  }

  private mergeRepeat(draft: FeedDraft, key: string): FeedEntry | null {
    let index = -1
    for (let i = this.items.length - 1; i >= 0; i--) {
      const e = this.items[i]
      if (e.repeatKey === key && e.pinned !== true && e.adopted === undefined) {
        index = i
        break
      }
    }
    if (index < 0) {
      return null
    }
    const prev = this.items[index]
    const since = prev.since ?? prev.time
    if (draft.time - since > REPEAT_WINDOW_S) {
      return null
    }
    this.items.splice(index, 1)
    const entry: FeedEntry = {
      ...prev,
      tier: highestTier(prev.tier, draft.tier),
      time: draft.time,
      since,
      count: prev.count + 1,
      ...(folds(key) ? { subject: { ...draft.subject }, gone: false, lastX: draft.x, lastY: draft.y } : {}),
    }
    this.items.push(entry)
    return entry
  }

  private mergeTarget(draft: FeedDraft, burst: BurstKey): number {
    if (draft.firstKey !== undefined) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        if (this.items[i].burst === burst && this.items[i].firstKey === draft.firstKey && this.items[i].pinned !== true && this.items[i].adopted === undefined) {
          return i
        }
      }
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].burst === burst && this.items[i].pinned !== true && this.items[i].adopted === undefined) {
        return Math.abs(draft.time - this.items[i].time) > BURST_WINDOW ? -1 : i
      }
    }
    return -1
  }

  private evict(): void {
    while (this.items.length > this.capacity) {
      this.items.splice(this.victimIndex(), 1)
    }
  }

  private victimIndex(): number {
    if (this.items.filter((e) => e.adopted !== undefined).length > ADOPTED_KEEP) {
      return this.items.findIndex((e) => e.adopted !== undefined)
    }
    const evictable = (e: FeedEntry): boolean => e.pinned !== true && e.adopted === undefined && e.story !== true
    const routine = this.items.findIndex((e) => e.tier === 'routine' && evictable(e))
    if (routine >= 0) {
      return routine
    }
    const notable = this.items.findIndex((e) => e.tier === 'notable' && evictable(e))
    if (notable >= 0) {
      return notable
    }
    const any = this.items.findIndex(evictable)
    return any >= 0 ? any : 0
  }
}
