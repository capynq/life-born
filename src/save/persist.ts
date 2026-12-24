import { Kind } from '../sim/bodies'
import { displayName, type NameBookState, type StoryEntry } from '../names/book'
import type { FeedRecord } from '../worker/feed'
import type { FrameData, WorkerSave } from '../worker/protocol'
import { emptyTally, tallyRecords, type AwayTally } from './away'
import { commitSave, forgetAll, type KeyValueStorage, type SaveStore } from './db'
import { RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type PageState, type SaveRecord, type SaveSummary, type StoredRecord, type UniverseOptions } from './format'
import { openRecord } from './packed'
import { SAVE_RETELL_MS } from './save.constants'

export const RESUME_FAILED_KEY = 'lifeborn.resumeFailed'
export const SAVE_INTERVAL_MS = 15000
export const SAVE_FAILED_HINT = 'Could not save this universe · storage is full or blocked'
export const SAVE_FORGOTTEN_HINT = 'Saved universes forgotten'
export const FORGET_FAILED_HINT = 'Could not forget the saved universes · storage is blocked'
export const ORPHAN_HINT = 'Could not remove an older saved universe · storage is blocked'
export const LAST_SEEN_KEY = 'lifeborn.lastSeen'
const NAMES_PREFIX = 'lifeborn.names.'
const PENDING_FEED_CAP = 500
const PAGE_OBJECTS: readonly (keyof PageState)[] = ['away', 'lastSeen', 'view', 'feed', 'galaxies', 'milestones', 'toasts', 'rogueCauses', 'chronicle', 'lateStory']
const PAGE_LISTS: readonly (keyof PageState)[] = ['pendingFeed', 'heartTitles', 'haloPairs', 'outsideZone']
const EXPORT_WAIT_MS = 4000

export interface StoryAway {
  name: string
  entry: StoryEntry
}

export function storiesSince(state: NameBookState, sinceSimTime: number): StoryAway[] {
  const found: (StoryAway & { time: number })[] = []
  for (const rec of state.records) {
    if (rec.adoptedAt === undefined) {
      continue
    }
    const name = displayName(rec)
    for (const entry of rec.story) {
      if (entry.time > sinceSimTime) {
        found.push({ name, entry, time: entry.time })
      }
    }
  }
  return found.sort((a, b) => b.time - a.time).map(({ name, entry }) => ({ name, entry }))
}

export function localIndexStorage(): KeyValueStorage {
  return {
    getItem: (key) => {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    },
    setItem: (key, value) => {
      try {
        window.localStorage.setItem(key, value)
      } catch {
        return
      }
    },
    removeItem: (key) => {
      try {
        window.localStorage.removeItem(key)
      } catch {
        return
      }
    },
  }
}

export function clearSavedNames(): boolean {
  try {
    const storage = window.localStorage
    const keys: string[] = []
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (key !== null && key.startsWith(NAMES_PREFIX)) {
        keys.push(key)
      }
    }
    for (const key of keys) {
      storage.removeItem(key)
    }
    return true
  } catch {
    return false
  }
}

export function noteLeftAt(key: string, at: number): void {
  try {
    window.localStorage.setItem(LAST_SEEN_KEY, JSON.stringify({ key, at }))
  } catch {
    return
  }
}

export function readLeftAt(key: string): number | undefined {
  try {
    const raw = window.localStorage.getItem(LAST_SEEN_KEY)
    const parsed = raw === null ? null : (JSON.parse(raw) as { key?: unknown; at?: unknown })
    return parsed !== null && parsed.key === key && typeof parsed.at === 'number' ? parsed.at : undefined
  } catch {
    return undefined
  }
}

export interface ResumeFailure {
  options: UniverseOptions
}

export function rememberResumeFailure(failure: ResumeFailure): void {
  try {
    window.sessionStorage.setItem(RESUME_FAILED_KEY, JSON.stringify(failure))
  } catch {
    return
  }
}

export function takeResumeFailure(): ResumeFailure | null {
  try {
    const raw = window.sessionStorage.getItem(RESUME_FAILED_KEY)
    window.sessionStorage.removeItem(RESUME_FAILED_KEY)
    if (raw === null) {
      return null
    }
    const parsed = JSON.parse(raw) as ResumeFailure
    return typeof parsed.options === 'object' ? parsed : null
  } catch {
    return null
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/* What a resume reads without asking: a record that lacks a part is damaged, and is refused here rather than half restored. */
export function isReadableRecord(record: SaveRecord): boolean {
  const page: unknown = record.page
  if (!isObject(page) || !isObject(page.names) || !Array.isArray(page.names.records)) {
    return false
  }
  if (!PAGE_OBJECTS.every((part) => isObject(page[part])) || !PAGE_LISTS.every((part) => Array.isArray(page[part]))) {
    return false
  }
  return isObject(record.summary) && isObject(record.snapshot) && isObject(record.host) && Array.isArray(record.host.jetLastAt)
}

export function reloadWith(search: string): void {
  location.replace(`${location.pathname}${search}${location.hash}`)
}

export type PagePieces = Omit<PageState, 'away' | 'lastSeen' | 'pendingFeed'>

export interface RecordInput {
  seed: number
  options: UniverseOptions
  savedAt: number
  save: WorkerSave
  frame: FrameData
  isHabitable: (id: number) => boolean
  yourStars: number
  galaxies: number
  pendingFeed: FeedRecord[]
  page: PagePieces
  away: AwayTally
  lastSeen: PageState['lastSeen']
}

export function buildRecord(input: RecordInput): StoredRecord {
  const { frame, save } = input
  let liveStars = 0
  let habitableStars = 0
  for (let i = 0; i < frame.count; i++) {
    if (frame.kind[i] === Kind.Star) {
      liveStars++
      if (input.isHabitable(frame.id[i])) {
        habitableStars++
      }
    }
  }
  const summary: SaveSummary = {
    simTime: save.time,
    epochTime: save.epochTime,
    stars: liveStars,
    galaxies: input.galaxies,
    habitable: habitableStars,
    yourStars: input.yourStars,
    heading: `Seed ${input.seed}`,
  }
  const page: PageState = { ...input.page, pendingFeed: input.pendingFeed, away: input.away, lastSeen: input.lastSeen }
  return {
    key: universeKey(input.seed, input.options),
    seed: input.seed,
    options: input.options,
    savedAt: input.savedAt,
    steps: save.steps,
    format: SAVE_FORMAT,
    fingerprint: SIM_FINGERPRINT,
    rules: RULES_VERSION,
    summary,
    packed: save.packed,
    page,
  }
}

export interface SaveDeps {
  seed: number
  options: UniverseOptions
  store: SaveStore | null
  resumed: SaveRecord | null
  readAutosave: () => boolean
  writeAutosave: (on: boolean) => void
  setWorkerAutosave: (ms: number) => void
  requestSave: () => void
  latest: () => FrameData | null
  peekFeed: () => readonly FeedRecord[]
  pieces: () => PagePieces
  isHabitable: (id: number) => boolean
  yourStars: () => number
  galaxyCount: () => number
  observeNames: (frame: FrameData) => void
  notify: (text: string) => void
  flashSaved: () => void
}

export class SavePersistence {
  private readonly deps: SaveDeps
  private on: boolean
  private away: AwayTally
  private lastSeen: PageState['lastSeen']
  private pending: (PageState['view'] & { selectedBody: number }) | null
  private savedAt: number | null = null
  /* When the player was last told that saving fails; null while saving works. */
  private failedToldAt: number | null = null
  private held = false
  private writing: Promise<void> = Promise.resolve()
  private readonly exports: ((record: SaveRecord | null) => void)[] = []

  constructor(deps: SaveDeps) {
    this.deps = deps
    const resumed = deps.resumed
    this.on = deps.readAutosave()
    this.away = resumed !== null ? resumed.page.away : emptyTally(0)
    this.lastSeen = resumed !== null ? resumed.page.lastSeen : { steps: 0, simTime: 0, wallMs: 0 }
    const view = resumed?.page.view
    this.pending = view !== undefined && view.selectedBody !== null ? { ...view, selectedBody: view.selectedBody } : null
  }

  get autosaveOn(): boolean {
    return this.on
  }

  get store(): SaveStore | null {
    return this.deps.store
  }

  exportNow(): Promise<SaveRecord | null> {
    return new Promise((resolve) => {
      const waiter = (record: SaveRecord | null): void => {
        resolve(record)
      }
      this.exports.push(waiter)
      this.deps.requestSave()
      setTimeout(() => {
        const at = this.exports.indexOf(waiter)
        if (at >= 0) {
          this.exports.splice(at, 1)
          resolve(null)
        }
      }, EXPORT_WAIT_MS)
    })
  }

  get autosaveMs(): number {
    return this.on ? SAVE_INTERVAL_MS : 0
  }

  status(): string {
    if (this.deps.store === null) {
      return 'unavailable in this browser'
    }
    if (!this.on) {
      return 'off'
    }
    if (this.savedAt === null) {
      return 'on · not saved yet'
    }
    return `on · saved ${Math.max(0, Math.round((Date.now() - this.savedAt) / 1000))} s ago`
  }

  setAutosave(on: boolean): void {
    this.on = on
    this.deps.writeAutosave(on)
    this.deps.setWorkerAutosave(on ? SAVE_INTERVAL_MS : 0)
  }

  /* While an opened file goes into the store, and after it until the page moves on, nothing of this page's universe is written: it may be the same universe. The player's autosave setting stays as it is. Saves missed under a hold that ends are made up for by one new save. The promise is kept once the saves already being written are done. */
  hold(held: boolean): Promise<void> {
    const missed = this.held && !held && this.on
    this.held = held
    if (missed) {
      this.deps.requestSave()
    }
    return this.writing
  }

  forget(): void {
    const store = this.deps.store
    const namesCleared = clearSavedNames()
    const done = store === null ? Promise.resolve() : forgetAll(store, localIndexStorage())
    done.then(
      () => {
        this.savedAt = null
        this.deps.notify(namesCleared ? SAVE_FORGOTTEN_HINT : FORGET_FAILED_HINT)
      },
      () => {
        this.deps.notify(FORGET_FAILED_HINT)
      },
    )
  }

  onSave(save: WorkerSave): void {
    const frame = this.deps.latest()
    const waiting = this.exports.splice(0)
    if (frame === null || (!this.on && waiting.length === 0)) {
      for (const resolve of waiting) {
        resolve(null)
      }
      return
    }
    this.deps.observeNames(frame)
    const record = buildRecord({
      seed: this.deps.seed,
      options: this.deps.options,
      savedAt: Date.now(),
      save,
      frame,
      isHabitable: this.deps.isHabitable,
      yourStars: this.deps.yourStars(),
      galaxies: this.deps.galaxyCount(),
      pendingFeed: this.deps.peekFeed().slice(-PENDING_FEED_CAP) as FeedRecord[],
      page: this.pieces(),
      away: this.away,
      lastSeen: this.lastSeen,
    })
    if (waiting.length > 0) {
      openRecord(record).then(
        (opened) => {
          for (const resolve of waiting) {
            resolve(opened)
          }
        },
        () => {
          for (const resolve of waiting) {
            resolve(null)
          }
        },
      )
    }
    const store = this.deps.store
    if (!this.on || this.held || store === null) {
      return
    }
    const before = this.writing
    const written = commitSave(store, localIndexStorage(), record).then(
      (result) => {
        this.savedAt = Date.now()
        this.failedToldAt = null
        this.deps.flashSaved()
        if (result.orphaned > 0) {
          this.deps.notify(ORPHAN_HINT)
        }
      },
      () => {
        if (this.failedToldAt === null || Date.now() - this.failedToldAt >= SAVE_RETELL_MS) {
          this.failedToldAt = Date.now()
          this.deps.notify(SAVE_FAILED_HINT)
        }
      },
    )
    this.writing = written.then(() => before, () => before)
  }

  /* Until the saved selection is taken (no tick runs in a hidden tab), the page does not hold the saved view yet, so a save keeps it. */
  private pieces(): PagePieces {
    const pieces = this.deps.pieces()
    return this.pending === null ? pieces : { ...pieces, view: { ...this.pending, speed: pieces.view.speed } }
  }

  noteFeed(records: readonly FeedRecord[]): void {
    if (document.hidden) {
      tallyRecords(this.away, records)
    }
  }

  observeLive(frame: FrameData | null): void {
    if (!document.hidden && frame !== null) {
      this.away = emptyTally(frame.time)
      this.lastSeen = { steps: frame.steps, simTime: frame.time, wallMs: Date.now() }
    }
  }

  takePendingSelect(frame: FrameData | null): { id: number; following: boolean } | null {
    if (this.pending === null || frame === null) {
      return null
    }
    const { selectedBody, following } = this.pending
    this.pending = null
    return { id: selectedBody, following }
  }

  bindPageEvents(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.on) {
        this.deps.requestSave()
      }
    })
    window.addEventListener('pagehide', () => {
      noteLeftAt(universeKey(this.deps.seed, this.deps.options), Date.now())
      if (this.on) {
        this.deps.requestSave()
      }
    })
  }
}
