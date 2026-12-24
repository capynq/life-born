import { Kind } from '../sim/bodies'
import { systemOfStar } from '../systems'
import type { SystemSpec } from '../systems/types'
import type { FrameData } from '../worker/protocol'
import type { FeedRecord } from '../worker/feed'
import { NameBook, displayName, type BookChange, type BookContext, type NameBookState, type RenameCheck, type RenameResult } from '../names/book'
import { planetRef } from '../names/bodyNames'
import { NamedSystems, type GivenBodyNames } from '../names/namedSystem'
import { loadSavedNames, saveSavedNames, type NameStorage } from '../names/store'
import { kindName, swallowedNote, runawayNote, type CardNaming } from '../ui/describe'
import { findHostStar } from '../ui/feedPolicy'
import { indexOfId } from '../ui/selection'
import { renameStillValid } from '../ui/nameEdit'
import type { KeyValueStorage } from '../ui/onboarding'
import { storyMessages } from '../ui/toastPolicy'
import type { NamingPort } from './ports'
import { BodyRenamer, type BodyRename } from './bodyRenamer'
import { savedRefOf, subjectKey, type RenameSubject } from './renameSubject'
import { say } from '../ui/messages'
import { remnantBook } from '../render/remnantBook'
import { remnantWords } from '../ui/remnantWords'

const NAME_HINT_KEY = 'lifeborn.nameHint'
const NAME_HINT_SHOWN = 'shown'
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
  private readonly given: Pick<GivenBodyNames, 'version' | 'get'>
  private readonly context: BookContext
  private readonly pending: BookChange[] = []
  private readonly bodies: BodyRenamer
  private renaming: string | null = null
  private star: { id: number; since: number } | null = null
  private takeHint: (() => void) | null = null

  constructor(seed: number, storage: KeyValueStorage, namesKey: string, resumed: NameBookState | undefined, port: NamingPort) {
    this.seed = seed
    this.storage = storage
    this.kv = {
      getItem: (name: string) => storage.get(name),
      setItem: (name: string, value: string) => storage.set(name, value),
    }
    this.key = namesKey
    this.port = port
    const book = new NameBook(seed, loadSavedNames(this.kv, namesKey))
    this.book = book
    if (resumed !== undefined) {
      this.book.importState(resumed)
    }
    this.systems = new NamedSystems(seed)
    this.bodies = new BodyRenamer({
      seed,
      book: this.book,
      baseNameOfSys: (sysId, bodyId) => this.baseNameOfSys(sysId, bodyId),
      hostSpecOf: (sysId, bodyId) => this.hostSpecOf(sysId, bodyId),
      galaxies: port.galaxies,
    })
    this.given = { get version() { return book.bodyVersion }, get: (ref) => book.bodyName(ref) }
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

  rename(text: string): RenameResult | BodyRename {
    const subject = this.port.subject()
    if (subject === null) {
      return { ok: false, reason: 'noBody' }
    }
    if (subject.kind !== 'record') {
      const done = this.bodies.rename(subject, text)
      if (done.ok) {
        saveSavedNames(this.kv, this.key, this.book.savedNames())
        this.saveNamed(subject, done)
      }
      return done
    }
    const id = subject.body
    const frame = this.port.latest()
    const wasAdopted = this.book.recordOfBody(id)?.adoptedAt !== undefined
    const result = this.book.rename(id, text, frame ? frame.time : 0, this.nounOf(id))
    if (result.ok) {
      saveSavedNames(this.kv, this.key, this.book.savedNames())
      if (!result.restored) {
        this.showStories(result.changes, true)
      } else if (wasAdopted && !this.port.quiet()) {
        this.port.hint(`${result.record.auto} is no longer saved`)
      }
    }
    return result
  }

  /* Naming a planet, moon or rogue planet saves it the first time, as naming a star does. */
  private saveNamed(subject: RenameSubject, done: BodyRename & { ok: true }): void {
    const ref = done.restored ? null : savedRefOf(subject)
    if (ref !== null && this.port.saveOnce(ref)) {
      this.port.toast([say('starAdopted', done.name)])
    }
  }

  /* A neutron star that has been drawn goes by the word its card says. */
  private kindWordAt(frame: { id: ArrayLike<number>; kind: ArrayLike<number>; flags: ArrayLike<number>; mass: ArrayLike<number> }, index: number): string {
    const id = frame.id[index]
    return remnantWords.nameOf(id, { neutron: remnantBook.shownNeutron(id) }) ?? kindName(frame.kind[index], frame.flags[index], frame.mass[index])
  }

  /* What the player named: a star, or the white dwarf, neutron star of some kind or black hole it is now. */
  private nounOf(id: number): string {
    const frame = this.port.latest()
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return !frame || index < 0 || frame.kind[index] === Kind.Star ? 'star' : this.kindWordAt(frame, index).toLowerCase()
  }

  releaseKey(key: number): void {
    if (this.book.releaseKey(key).ok) {
      saveSavedNames(this.kv, this.key, this.book.savedNames())
    }
  }

  checkName(text: string): RenameCheck {
    const subject = this.port.subject()
    if (subject !== null && subject.kind !== 'record') {
      return this.bodies.check(subject, text)
    }
    const id = subject === null ? null : subject.body
    const rec = id === null ? undefined : this.book.recordOfBody(id)
    return this.book.validate(text, rec === undefined ? -1 : rec.key)
  }

  beginRename(): void {
    const subject = this.port.subject()
    this.renaming = subject === null ? null : subjectKey(subject)
  }

  renameStale(): boolean {
    const subject = this.port.subject()
    return !renameStillValid(this.renaming, subject === null ? null : subjectKey(subject))
  }

  /* The card naming of a planet, moon, rogue planet or galaxy, the same shape a star's has. */
  namingOfSubject(subject: Exclude<RenameSubject, { kind: 'record' }>): CardNaming | undefined {
    return this.bodies.namingOf(subject)
  }

  /* A rogue planet's title: the name the player gave it, else the one built from where it came from. */
  rogueTitle(sysId: number, planetIndex: number, fallback: string): string {
    return this.book.bodyName(planetRef(sysId, planetIndex)) ?? fallback
  }

  hostSpecOf(sysId: number, bodyId?: number): SystemSpec {
    return this.systems.of(sysId, this.baseNameOfSys(sysId, bodyId), this.given)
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
    return frame.kind[index] === Kind.Star ? designation : this.kindWordAt(frame, index)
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

  /* A star flung from its home when its partner died. */
  flung(bodyId: number): boolean {
    return this.book.recordOfBody(bodyId)?.runawayFrom !== undefined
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
    if (this.port.tipsOn() && !this.port.quiet() && at - this.star.since >= NAME_HINT_MS && this.storage.get(NAME_HINT_KEY) !== NAME_HINT_SHOWN) {
      this.storage.set(NAME_HINT_KEY, NAME_HINT_SHOWN)
      this.takeHint = this.port.hint(NAME_HINT) || null
    }
  }

  hintAway(): void {
    this.takeHint?.()
    this.takeHint = null
  }

  /* The naming tip may be shown once more. */
  hintAgain(): void {
    this.storage.set(NAME_HINT_KEY, '')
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
