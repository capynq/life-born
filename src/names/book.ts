import { SIM_FINGERPRINT } from '../save/format'
import { systemOfStar } from '../systems/seed'
import { onCompact } from './bookAbsorbs'
import { onFeed } from './bookFeed'
import { observeFrame } from './bookFrame'
import { addStory, copyRecord, letterOf, SAVE_V, SUCCESSOR_HOPS } from './bookHelpers'
import { checkBodyName, checkFreeName, renameBody } from './bodyNames'
import { baseOfBody, nameOfBody, nameTaken, ownNames, recordOfBody, reserveGiven } from './bookRegistry'
import { createBookState, type BookState } from './bookState'
import { cleanGiven, isBlocked, NAME_CHARS, NAME_MAX } from './generate'
import type { BodyRenameResult, BookChange, BookContext, BookInput, EndedBy, NameBookState, NameFrame, NameRecord, RenameCheck, RenameResult, SavedNames } from './bookTypes'

export * from './bookTypes'
export { displayName } from './bookHelpers'

export class NameBook {
  private readonly s: BookState

  constructor(seed: number, saved?: SavedNames) {
    this.s = createBookState(seed)
    if (saved === undefined || saved.v !== SAVE_V) {
      return
    }
    for (const name of saved.everGiven) {
      reserveGiven(this.s, name)
    }
    for (const [key, name, shared] of saved.given) {
      this.s.pending.set(key, { name, shared })
      reserveGiven(this.s, name)
    }
    for (const [ref, name] of saved.bodies ?? []) {
      this.s.bodies.set(ref, name)
      reserveGiven(this.s, name)
    }
  }

  /* The name a player gave a planet or moon (see bodyNames.ts for its ref), and a counter that moves whenever any such name changes. */
  bodyName(ref: string): string | undefined {
    return this.s.bodies.get(ref)
  }

  get bodyVersion(): number {
    return this.s.bodyVersion
  }

  checkBody(ref: string, text: string, generated: string, siblings: readonly string[]): RenameCheck {
    return checkBodyName(this.s, ref, text, generated, siblings)
  }

  renameBody(ref: string, text: string, generated: string, siblings: readonly string[]): BodyRenameResult {
    return renameBody(this.s, ref, text, generated, siblings)
  }

  /* The same check for a thing the book does not track, such as a galaxy: own are the lowercase names it may keep, others the lowercase names it may not take. */
  checkOther(text: string, own: readonly string[], others: readonly string[]): RenameCheck {
    return checkFreeName(this.s, text, new Set(own), new Set(others))
  }

  reserve(name: string): void {
    reserveGiven(this.s, name)
  }

  apply(records: readonly BookInput[], ctx: BookContext): BookChange[] {
    const out: BookChange[] = []
    for (const input of records) {
      if (input.type === 'compactAbsorbed') {
        onCompact(this.s, input, ctx, out)
      } else {
        onFeed(this.s, input, ctx, out)
      }
    }
    return out
  }

  baseOfBody(id: number): string | undefined {
    return baseOfBody(this.s, id)
  }

  observeFrame(frame: NameFrame, nowMs: number, ctx: BookContext): BookChange[] {
    return observeFrame(this.s, frame, nowMs, ctx)
  }

  recordOfBody(id: number): NameRecord | undefined {
    return recordOfBody(this.s, id)
  }

  record(key: number): NameRecord | undefined {
    return this.s.byKey.get(key)
  }

  nameOfBody(id: number): string | undefined {
    return nameOfBody(this.s, id)
  }

  componentName(id: number, which: 0 | 1): string {
    const rec = recordOfBody(this.s, id)
    if (rec === undefined) {
      return ''
    }
    return `${rec.given ?? rec.auto} ${letterOf(which)}`
  }

  tagOfBody(id: number): string {
    const rec = recordOfBody(this.s, id)
    return rec === undefined ? '' : systemOfStar(this.s.seed, rec.origin).designation
  }

  successorOf(id: number): number | null {
    let current = id
    for (let hop = 0; hop <= SUCCESSOR_HOPS; hop++) {
      if (this.s.byBody.has(current)) {
        return current
      }
      const next = this.s.moved.get(current)
      if (next === undefined || next === current) {
        return null
      }
      current = next
    }
    return null
  }

  /* Where a saved star went when its body id changed: the same record's next body, never the record that absorbed or swallowed it. */
  heirOf(id: number): number | null {
    let current = id
    for (let hop = 0; hop <= SUCCESSOR_HOPS; hop++) {
      if (this.s.byBody.has(current)) {
        return current
      }
      if (this.s.endings.has(current)) {
        return null
      }
      const next = this.s.moved.get(current)
      if (next === undefined || next === current) {
        return null
      }
      current = next
    }
    return null
  }

  validate(text: string, forKey: number): RenameCheck {
    const name = cleanGiven(text)
    if (name === '') {
      return { ok: true, name }
    }
    if (name.length > NAME_MAX) {
      return { ok: false, reason: 'tooLong' }
    }
    if (!NAME_CHARS.test(name) || isBlocked(name)) {
      return { ok: false, reason: 'badChars' }
    }
    const own = ownNames(this.s, forKey)
    if (nameTaken(this.s, name.toLowerCase(), own)) {
      return { ok: false, reason: 'taken' }
    }
    const suffix = /^(.+) ([AB])$/.exec(name)
    if (suffix !== null && nameTaken(this.s, suffix[1].toLowerCase(), own)) {
      return { ok: false, reason: 'taken' }
    }
    return { ok: true, name }
  }

  rename(bodyId: number, text: string, time: number, noun = 'star'): RenameResult {
    const rec = recordOfBody(this.s, bodyId)
    if (rec === undefined) {
      return { ok: false, reason: 'noBody' }
    }
    const check = this.validate(text, rec.key)
    if (!check.ok) {
      return { ok: false, reason: check.reason }
    }
    if (check.name === '') {
      this.restore(rec, bodyId)
      return { ok: true, record: rec, restored: true, changes: [] }
    }
    rec.givenShared = rec.letter === undefined && this.s.pairBodies.has(bodyId)
    rec.given = check.name
    const changes: BookChange[] = []
    if (rec.adoptedAt === undefined) {
      rec.adoptedAt = time
      const at = this.s.lastSeen.get(bodyId) ?? { x: 0, y: 0 }
      addStory(rec, 'adopted', `You named this ${noun} ${check.name}`, { time, ...at }, changes)
    }
    reserveGiven(this.s, check.name)
    return { ok: true, record: rec, restored: false, changes }
  }

  releaseKey(key: number): RenameResult {
    const rec = this.s.byKey.get(key)
    if (rec === undefined || rec.adoptedAt === undefined) {
      return { ok: false, reason: 'noBody' }
    }
    this.restore(rec, rec.body)
    return { ok: true, record: rec, restored: true, changes: [] }
  }

  private restore(rec: NameRecord, bodyId: number | null): void {
    delete rec.given
    delete rec.givenShared
    delete rec.adoptedAt
    rec.story = []
    if (bodyId !== null) {
      this.s.lastSeen.delete(bodyId)
    }
  }

  endingOf(id: number): string | undefined {
    return this.s.endings.get(id)
  }

  /* The body that swallowed or scattered this one, when the ending named one; not saved, so a resumed run offers none. */
  endedByOf(id: number): EndedBy | undefined {
    return this.s.endedBy.get(id)
  }

  adopted(): NameRecord[] {
    return [...this.s.byKey.values()].filter((rec) => rec.adoptedAt !== undefined)
  }

  exportState(): NameBookState {
    return {
      v: SAVE_V,
      records: [...this.s.byKey.values()].map(copyRecord),
      retired: [...this.s.retired],
      recent: [...this.s.recent],
      everGiven: [...this.s.everGiven],
      bornCount: this.s.bornCount,
      shortUsed: this.s.shortUsed,
      moved: [...this.s.moved],
      endings: [...this.s.endings],
      used: [...this.s.used],
      ...(this.s.bodies.size > 0 ? { bodies: [...this.s.bodies] } : {}),
    }
  }

  importState(state: NameBookState): void {
    this.s.byKey.clear()
    this.s.byBody.clear()
    this.s.used.clear()
    this.s.recent.clear()
    this.s.moved.clear()
    this.s.pending.clear()
    this.s.pairBodies.clear()
    this.s.missingSince.clear()
    this.s.lastSeen.clear()
    this.s.typeIaPending.clear()
    this.s.retired = [...state.retired]
    this.s.everGiven = [...state.everGiven]
    this.s.bornCount = state.bornCount
    this.s.shortUsed = state.shortUsed
    for (const name of state.used) {
      this.s.used.add(name)
    }
    for (const rec of state.records) {
      const copy = copyRecord(rec)
      this.s.byKey.set(copy.key, copy)
      if (copy.body !== null) {
        this.s.byBody.set(copy.body, copy.key)
      }
    }
    for (const [id, name] of state.recent) {
      this.s.recent.set(id, name)
    }
    for (const [from, to] of state.moved) {
      this.s.moved.set(from, to)
    }
    this.s.endings.clear()
    this.s.endedBy.clear()
    for (const [id, text] of state.endings ?? []) {
      this.s.endings.set(id, text)
    }
    this.s.bodies.clear()
    for (const [ref, name] of state.bodies ?? []) {
      this.s.bodies.set(ref, name)
    }
    this.s.bodyVersion++
  }

  savedNames(): SavedNames {
    const given: [number, string, boolean][] = []
    for (const [key, entry] of this.s.pending) {
      given.push([key, entry.name, entry.shared])
    }
    for (const rec of this.s.byKey.values()) {
      if (rec.given !== undefined) {
        given.push([rec.key, rec.given, rec.givenShared === true])
      }
    }
    given.sort((a, b) => a[0] - b[0])
    return { v: SAVE_V, fingerprint: SIM_FINGERPRINT, given, everGiven: [...this.s.everGiven], ...(this.s.bodies.size > 0 ? { bodies: [...this.s.bodies] } : {}) }
  }
}
