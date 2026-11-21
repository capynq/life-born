import { Kind } from '../sim/bodies'
import { systemOfStar } from '../systems'
import type { SystemSpec } from '../systems/types'
import type { FrameData } from '../worker/protocol'
import type { FeedRecord } from '../worker/feed'
import { NameBook, displayName, type BookChange, type BookContext, type NameBookState, type RenameCheck, type RenameResult } from '../names/book'
import { NamedSystems } from '../names/namedSystem'
import { loadSavedNames, saveSavedNames, type NameStorage } from '../names/store'
import { kindName, swallowedNote, runawayNote, type CardNaming } from '../ui/describe'
import { findHostStar } from '../ui/feedPolicy'
import { indexOfId } from '../ui/selection'
import { renameStillValid } from '../ui/nameEdit'
import type { KeyValueStorage } from '../ui/onboarding'
import { storyMessages } from '../ui/toastPolicy'
import type { NamingPort } from './ports'

const NAME_HINT_KEY = 'lifeborn.nameHint'
const NAME_HINT_MS = 5000
const NAME_HINT = "Click a star's name to make it yours"

export class Naming {
  readonly book: NameBook
  private readonly seed: number
  private readonly storage: KeyValueStorage
  private readonly kv: NameStorage
  private readonly key: string
  private readonly port: NamingPort
  private readonly systems: NamedSystems
  private readonly context: BookContext
  private readonly pending: BookChange[] = []
  private renaming: number | null = null
  private star: { id: number; since: number } | null = null

  constructor(seed: number, storage: KeyValueStorage, namesKey: string, resumed: NameBookState | undefined, port: NamingPort) {
    this.seed = seed
    this.storage = storage
    this.kv = {
      getItem: (name: string) => storage.get(name),
      setItem: (name: string, value: string) => storage.set(name, value),
    }
    this.key = namesKey
    this.port = port
    this.book = new NameBook(seed, loadSavedNames(this.kv, namesKey))
    if (resumed !== undefined) {
      this.book.importState(resumed)
    }
    this.systems = new NamedSystems(seed)
    this.context = {
      galaxyNameOfBody: (id) => port.galaxyNameOfBody(id),
      heartTitleOf: (holeId) => port.heartTitleOf(holeId),
      hostOfSystem: (sysId) => {
        const frame = port.latest()
        return frame ? findHostStar(frame, sysId) : undefined
      },
      massOf: (id) => port.massOf(id),
    }
  }

  noteFeed(records: readonly FeedRecord[]): void {
    this.pending.push(...this.book.apply(records, this.context))
  }

  observeFrame(frame: FrameData, at: number): void {
    this.showStories(this.book.observeFrame(frame, at, this.context), true)
  }

  flushStories(): void {
    this.showStories(this.pending.splice(0), false)
  }

  rename(text: string): RenameResult {
    const id = this.port.selected()
    if (id === null) {
      return { ok: false, reason: 'noBody' }
    }
    const frame = this.port.latest()
    const wasAdopted = this.book.recordOfBody(id)?.adoptedAt !== undefined
    const result = this.book.rename(id, text, frame ? frame.time : 0)
    if (result.ok) {
      saveSavedNames(this.kv, this.key, this.book.savedNames())
      if (!result.restored) {
        this.showStories(result.changes, true)
      } else if (wasAdopted && !this.port.quiet()) {
        this.port.hint(`${result.record.auto} is no longer one of your stars`)
      }
    }
    return result
  }

  releaseKey(key: number): void {
    if (this.book.releaseKey(key).ok) {
      saveSavedNames(this.kv, this.key, this.book.savedNames())
    }
  }

  checkName(text: string): RenameCheck {
    const id = this.port.selected()
    const rec = id === null ? undefined : this.book.recordOfBody(id)
    return this.book.validate(text, rec === undefined ? -1 : rec.key)
  }

  beginRename(): void {
    this.renaming = this.port.selected()
  }

  renameStale(): boolean {
    return !renameStillValid(this.renaming, this.port.selected())
  }

  hostSpecOf(sysId: number, bodyId?: number): SystemSpec {
    return this.systems.of(sysId, this.baseNameOfSys(sysId, bodyId))
  }

  bodyTitle(starId: number): string {
    const named = this.book.nameOfBody(starId)
    if (named !== undefined) {
      return named
    }
    const designation = systemOfStar(this.seed, this.port.systemOf(starId)).designation
    const frame = this.port.latest()
    const index = frame ? indexOfId(frame.id, frame.count, starId) : -1
    if (!frame || index < 0) {
      return designation
    }
    return frame.kind[index] === Kind.Star ? designation : kindName(frame.kind[index], frame.flags[index])
  }

  namingOf(bodyId: number, kind: number, fallback: string): CardNaming | undefined {
    const rec = this.book.recordOfBody(bodyId)
    if (rec === undefined) {
      return kind === Kind.Star ? { name: fallback, tag: '', generated: fallback, editable: false } : undefined
    }
    return {
      name: displayName(rec),
      tag: systemOfStar(this.seed, rec.origin).designation,
      generated: rec.auto,
      editable: true,
      adopted: rec.adoptedAt !== undefined,
    }
  }

  notesOf(bodyId: number): string[] {
    const rec = this.book.recordOfBody(bodyId)
    if (rec === undefined) {
      return []
    }
    return [swallowedNote(rec.swallowed, rec.swallowedCount), runawayNote(rec.runawayFrom)].filter((note): note is string => note !== undefined)
  }

  noteStar(at: number): void {
    const id = this.port.selected()
    if (id === null || this.book.recordOfBody(id) === undefined) {
      this.star = null
      return
    }
    if (this.star === null || this.star.id !== id) {
      this.star = { id, since: at }
      return
    }
    if (!this.port.quiet() && at - this.star.since >= NAME_HINT_MS && this.storage.get(NAME_HINT_KEY) === null) {
      this.storage.set(NAME_HINT_KEY, 'shown')
      this.port.hint(NAME_HINT)
    }
  }

  private baseNameOfSys(sysId: number, bodyId?: number): string {
    const frame = this.port.latest()
    const body = bodyId ?? (frame ? findHostStar(frame, sysId) : undefined)
    return (body === undefined ? undefined : this.book.baseOfBody(body)) ?? systemOfStar(this.seed, sysId).designation
  }

  private showStories(changes: readonly BookChange[], rows: boolean): void {
    if (rows) {
      for (const change of changes) {
        this.port.pushStory(change, this.book.record(change.key)?.body ?? null)
      }
    }
    if (changes.length > 0) {
      this.port.toast(storyMessages(changes))
    }
  }
}
