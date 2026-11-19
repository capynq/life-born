import { HOLE_STATE } from '../features/smbh'
import { SIM_FINGERPRINT } from '../save/format'
import { Flag, Kind } from '../sim/bodies'
import { isDisruption } from '../systems/pairDisplay'
import { systemOfStar } from '../systems/seed'
import type { FeedRecord } from '../worker/feed'
import { candidateName, cleanGiven, isBlocked, isUsableName, MAX_ATTEMPTS, NAME_CHARS, NAME_MAX, tierFor, type Tier } from './generate'

export type Letter = 'A' | 'B'
export type EndKind = 'mergedInto' | 'scattered' | 'swallowed' | 'torn' | 'typeIa' | 'lost'
export type StoryKind =
  | 'adopted' | 'giant' | 'whiteDwarf' | 'neutronStar' | 'blackHole' | 'supernova'
  | 'absorbed' | 'nova' | 'pairSplit' | 'runaway' | 'heart' | EndKind

export interface StoryEntry {
  kind: StoryKind
  time: number
  text: string
  x: number
  y: number
}

export interface NameRecord {
  key: number
  origin: number
  auto: string
  given?: string
  givenShared?: boolean
  letter?: Letter
  body: number | null
  bornAt: number
  swallowed: string[]
  swallowedCount: number
  runawayFrom?: string
  adoptedAt?: number
  ended?: { kind: EndKind; time: number; x: number; y: number; by?: string; intoKey?: number }
  story: StoryEntry[]
  wasGiant?: boolean
  wasHeart?: boolean
}

export function displayName(r: NameRecord): string {
  const base = r.given ?? r.auto
  const lettered = r.letter !== undefined && (r.given === undefined || r.givenShared === true)
  return lettered ? `${base} ${r.letter}` : base
}

export interface BookContext {
  galaxyNameOfBody(id: number): string | undefined
  heartTitleOf(holeId: number): string | null
  hostOfSystem(sysId: number): number | undefined
  massOf(id: number): number | undefined
}

export interface FeedNames {
  subject?: string
  planet?: string
  other?: string
  remnant?: string
  hole?: string
  winner?: 'subject' | 'other'
  outcome?: 'absorbs' | 'scattered' | 'swallowed' | 'torn'
  adopted?: number
}

export interface CompactAbsorbedInput {
  type: 'compactAbsorbed'
  time: number
  x: number
  y: number
  keepId: number
  lostId: number
  keepKind: number
  lostKind: number
  names?: FeedNames
}

export type BookInput = FeedRecord | CompactAbsorbedInput

interface CompactParts {
  time: number
  x: number
  y: number
  keepId: number
  lostId: number
  keepKind: number
  lostKind: number
}

function compactPartsOf(input: BookInput): CompactParts {
  if ('keepId' in input) {
    return input
  }
  return {
    time: input.time,
    x: input.x,
    y: input.y,
    keepId: input.subjectId,
    lostId: input.otherId,
    keepKind: numberExtra(input, 'keepKind') ?? -1,
    lostKind: numberExtra(input, 'lostKind') ?? -1,
  }
}

export interface BookChange {
  key: number
  name: string
  story: StoryEntry
  ended: boolean
}

export interface NameFrame {
  count: number
  time: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  flags: ArrayLike<number>
  holeState: ArrayLike<number>
  x?: ArrayLike<number>
  y?: ArrayLike<number>
  pairStage?: ArrayLike<number>
}

export type RenameCheck = { ok: true; name: string } | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' }
export type RenameResult =
  | { ok: true; record: NameRecord; restored: boolean; changes: BookChange[] }
  | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' | 'noBody' }

export interface NameBookState {
  v: 1
  records: NameRecord[]
  retired: string[]
  recent: [number, string][]
  everGiven: string[]
  bornCount: number
  shortUsed: number
  moved: [number, number][]
  used: string[]
}

export interface SavedNames {
  v: 1
  fingerprint: string
  given: [key: number, name: string, shared: boolean][]
  everGiven: string[]
}

const SAVE_V = 1
const STAR_LIKE: ReadonlySet<number> = new Set([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])
const HOLE_CENTRAL: ReadonlySet<number> = new Set([HOLE_STATE.belowTarget, HOLE_STATE.atCap])
const ENDINGS: ReadonlySet<StoryKind> = new Set<StoryKind>(['mergedInto', 'scattered', 'swallowed', 'torn', 'typeIa', 'lost'])
const STORY_CAP = 40
const SWALLOWED_CAP = 8
const RECENT_CAP = 512
const MOVED_CAP = 512
const LOST_AFTER_MS = 2000
const SUCCESSOR_HOPS = 16

interface At {
  time: number
  x: number
  y: number
}

interface EndLink {
  by?: string
  intoKey?: number
  successor?: number
}

function letterOf(which: number): Letter {
  return which === 0 ? 'A' : 'B'
}

function numberExtra(r: FeedRecord, key: string): number | undefined {
  const value = r.extra?.[key]
  return typeof value === 'number' ? value : undefined
}

function stringExtra(r: FeedRecord, key: string): string | undefined {
  const value = r.extra?.[key]
  return typeof value === 'string' ? value : undefined
}

function flagExtra(r: FeedRecord, key: string): boolean {
  return r.extra?.[key] === true
}

function adoptedOf(...records: (NameRecord | undefined)[]): number | undefined {
  for (const r of records) {
    if (r !== undefined && r.adoptedAt !== undefined) {
      return r.key
    }
  }
  return undefined
}

function isEnding(kind: StoryKind): boolean {
  return ENDINGS.has(kind)
}

function trimStory(list: StoryEntry[]): void {
  while (list.length > STORY_CAP) {
    const index = list.findIndex((entry) => !isEnding(entry.kind))
    if (index < 0) {
      list.shift()
    } else {
      list.splice(index, 1)
    }
  }
}

function copyRecord(r: NameRecord): NameRecord {
  const copy: NameRecord = { ...r, swallowed: [...r.swallowed], story: r.story.map((entry) => ({ ...entry })) }
  if (r.ended !== undefined) {
    copy.ended = { ...r.ended }
  }
  return copy
}

function pushCapped<T>(list: T[], value: T, cap: number): void {
  list.push(value)
  if (list.length > cap) {
    list.shift()
  }
}

function setCapped<K, V>(map: Map<K, V>, key: K, value: V, cap: number): void {
  map.delete(key)
  map.set(key, value)
  if (map.size > cap) {
    const oldest = map.keys().next()
    if (!oldest.done) {
      map.delete(oldest.value)
    }
  }
}

let warnedUnknown = false

export class NameBook {
  private readonly seed: number
  private readonly byKey = new Map<number, NameRecord>()
  private readonly byBody = new Map<number, number>()
  private readonly used = new Set<string>()
  private readonly recent = new Map<number, string>()
  private readonly moved = new Map<number, number>()
  private readonly pending = new Map<number, { name: string; shared: boolean }>()
  private readonly pairBodies = new Set<number>()
  private readonly missingSince = new Map<number, number>()
  private readonly lastSeen = new Map<number, { x: number; y: number }>()
  private readonly typeIaPending = new Set<number>()
  private readonly endings = new Map<number, string>()
  private everGiven: string[] = []
  private retired: string[] = []
  private bornCount = 0
  private shortUsed = 0

  constructor(seed: number, saved?: SavedNames) {
    this.seed = seed
    if (saved === undefined || saved.v !== SAVE_V || saved.fingerprint !== SIM_FINGERPRINT) {
      return
    }
    for (const name of saved.everGiven) {
      this.reserveGiven(name)
    }
    for (const [key, name, shared] of saved.given) {
      this.pending.set(key, { name, shared })
      this.reserveGiven(name)
    }
  }

  apply(records: readonly BookInput[], ctx: BookContext): BookChange[] {
    const out: BookChange[] = []
    for (const input of records) {
      if (input.type === 'compactAbsorbed') {
        this.onCompact(input, ctx, out)
      } else {
        this.onFeed(input, ctx, out)
      }
    }
    return out
  }

  baseOfBody(id: number): string | undefined {
    const rec = this.recordOfBody(id)
    return rec === undefined ? undefined : rec.given ?? rec.auto
  }

  observeFrame(frame: NameFrame, nowMs: number, ctx: BookContext): BookChange[] {
    const out: BookChange[] = []
    const present = new Set<number>()
    for (let i = 0; i < frame.count; i++) {
      const id = frame.id[i]
      present.add(id)
      const kind = frame.kind[i]
      if (!STAR_LIKE.has(kind)) {
        continue
      }
      if (frame.pairStage !== undefined) {
        if (frame.pairStage[i] > 0) {
          this.pairBodies.add(id)
        } else {
          this.pairBodies.delete(id)
        }
      }
      const x = frame.x?.[i] ?? 0
      const y = frame.y?.[i] ?? 0
      const rec = this.ensure(id, frame.time, x, y)
      if (rec.adoptedAt !== undefined) {
        this.lastSeen.set(id, { x, y })
      }
      const at: At = { time: frame.time, x, y }
      if ((frame.flags[i] & Flag.Giant) !== 0 && rec.adoptedAt !== undefined && rec.wasGiant !== true) {
        rec.wasGiant = true
        this.addStory(rec, 'giant', `${displayName(rec)} swelled into a red giant`, at, out)
      }
      if (kind === Kind.BlackHole && HOLE_CENTRAL.has(frame.holeState[i]) && rec.adoptedAt !== undefined && rec.wasHeart !== true) {
        rec.wasHeart = true
        const title = ctx.heartTitleOf(id)
        const text = title === null ? `${displayName(rec)} settled at the centre` : `${displayName(rec)} is now the ${title}`
        this.addStory(rec, 'heart', text, at, out)
      }
    }
    this.sweepMissing(present, frame.time, nowMs, out)
    return out
  }

  recordOfBody(id: number): NameRecord | undefined {
    const key = this.byBody.get(id)
    return key === undefined ? undefined : this.byKey.get(key)
  }

  record(key: number): NameRecord | undefined {
    return this.byKey.get(key)
  }

  nameOfBody(id: number): string | undefined {
    const rec = this.recordOfBody(id)
    if (rec !== undefined) {
      return displayName(rec)
    }
    return this.recent.get(id)
  }

  componentName(id: number, which: 0 | 1): string {
    const rec = this.recordOfBody(id)
    if (rec === undefined) {
      return ''
    }
    return `${rec.given ?? rec.auto} ${letterOf(which)}`
  }

  tagOfBody(id: number): string {
    const rec = this.recordOfBody(id)
    return rec === undefined ? '' : systemOfStar(this.seed, rec.origin).designation
  }

  successorOf(id: number): number | null {
    let current = id
    for (let hop = 0; hop <= SUCCESSOR_HOPS; hop++) {
      if (this.byBody.has(current)) {
        return current
      }
      const next = this.moved.get(current)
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
    const own = this.ownNames(forKey)
    if (this.nameTaken(name.toLowerCase(), own)) {
      return { ok: false, reason: 'taken' }
    }
    const suffix = /^(.+) ([AB])$/.exec(name)
    if (suffix !== null && this.nameTaken(suffix[1].toLowerCase(), own)) {
      return { ok: false, reason: 'taken' }
    }
    return { ok: true, name }
  }

  rename(bodyId: number, text: string, time: number): RenameResult {
    const rec = this.recordOfBody(bodyId)
    if (rec === undefined) {
      return { ok: false, reason: 'noBody' }
    }
    const check = this.validate(text, rec.key)
    if (!check.ok) {
      return { ok: false, reason: check.reason }
    }
    if (check.name === '') {
      delete rec.given
      delete rec.givenShared
      delete rec.adoptedAt
      rec.story = []
      this.lastSeen.delete(bodyId)
      return { ok: true, record: rec, restored: true, changes: [] }
    }
    rec.givenShared = rec.letter === undefined && this.pairBodies.has(bodyId)
    rec.given = check.name
    const changes: BookChange[] = []
    if (rec.adoptedAt === undefined) {
      rec.adoptedAt = time
      const at = this.lastSeen.get(bodyId) ?? { x: 0, y: 0 }
      this.addStory(rec, 'adopted', `You named this star ${check.name}`, { time, ...at }, changes)
    }
    this.reserveGiven(check.name)
    return { ok: true, record: rec, restored: false, changes }
  }

  endingOf(id: number): string | undefined {
    return this.endings.get(id)
  }

  adopted(): NameRecord[] {
    return [...this.byKey.values()].filter((rec) => rec.adoptedAt !== undefined)
  }

  exportState(): NameBookState {
    return {
      v: SAVE_V,
      records: [...this.byKey.values()].map(copyRecord),
      retired: [...this.retired],
      recent: [...this.recent],
      everGiven: [...this.everGiven],
      bornCount: this.bornCount,
      shortUsed: this.shortUsed,
      moved: [...this.moved],
      used: [...this.used],
    }
  }

  importState(state: NameBookState): void {
    this.byKey.clear()
    this.byBody.clear()
    this.used.clear()
    this.recent.clear()
    this.moved.clear()
    this.pending.clear()
    this.pairBodies.clear()
    this.missingSince.clear()
    this.lastSeen.clear()
    this.typeIaPending.clear()
    this.retired = [...state.retired]
    this.everGiven = [...state.everGiven]
    this.bornCount = state.bornCount
    this.shortUsed = state.shortUsed
    for (const name of state.used) {
      this.used.add(name)
    }
    for (const rec of state.records) {
      const copy = copyRecord(rec)
      this.byKey.set(copy.key, copy)
      if (copy.body !== null) {
        this.byBody.set(copy.body, copy.key)
      }
    }
    for (const [id, name] of state.recent) {
      this.recent.set(id, name)
    }
    for (const [from, to] of state.moved) {
      this.moved.set(from, to)
    }
  }

  savedNames(): SavedNames {
    const given: [number, string, boolean][] = []
    for (const [key, entry] of this.pending) {
      given.push([key, entry.name, entry.shared])
    }
    for (const rec of this.byKey.values()) {
      if (rec.given !== undefined) {
        given.push([rec.key, rec.given, rec.givenShared === true])
      }
    }
    given.sort((a, b) => a[0] - b[0])
    return { v: SAVE_V, fingerprint: SIM_FINGERPRINT, given, everGiven: [...this.everGiven] }
  }

  private onFeed(r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
    switch (r.type) {
      case 'starBorn':
        this.onBorn(r)
        return
      case 'starDied':
        this.onDied(r, out)
        return
      case 'starCollision':
        this.onCollision(r, out)
        return
      case 'blackHoleCapture':
        this.onCapture(r, ctx, out)
        return
      case 'holesMerged':
        this.onHolesMerged(r, out)
        return
      case 'nova':
        this.onNova(r, out)
        return
      case 'typeIa':
        this.typeIaPending.add(r.subjectId)
        r.names = { subject: this.nameOfBody(r.subjectId), adopted: adoptedOf(this.recordOfBody(r.subjectId)) }
        return
      case 'pairBroken':
        this.onPairBroken(r, ctx, out)
        return
      case 'planetStripped': {
        const subject = this.hostName(r.subjectId, ctx)
        r.names = { subject, planet: subject === undefined ? undefined : this.planetNameOf(r.subjectId, r.value, subject), adopted: this.hostAdopted(r.subjectId, ctx) }
        return
      }
      case 'blackHoleJet':
        r.names = { hole: this.holeLabel(r.subjectId, ctx) }
        return
      case 'rogueAbsorbed':
        r.names = { other: this.nameOfBody(r.otherId) }
        return
      default:
        return
    }
  }

  private onBorn(r: FeedRecord): void {
    const rec = this.recordOfBody(r.subjectId) ?? this.birth(r.subjectId, r.time, r.x, r.y, r.subjectId)
    r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
  }

  private onDied(r: FeedRecord, out: BookChange[]): void {
    const id = r.subjectId
    const remnantId = r.otherId
    const at: At = { time: r.time, x: r.x, y: r.y }
    const pair = flagExtra(r, 'pair')
    const which = numberExtra(r, 'which') === 1 ? 1 : 0
    const rec = this.recordOfBody(id)
    if (rec === undefined) {
      if (remnantId >= 0 && remnantId !== id) {
        const remnant = this.ensure(remnantId, at.time, at.x, at.y)
        r.names = { remnant: displayName(remnant), adopted: adoptedOf(remnant) }
      }
      return
    }
    const adopted = adoptedOf(rec)
    if (pair && remnantId === id) {
      const component = `${rec.given ?? rec.auto} ${letterOf(which)}`
      this.addStory(rec, 'whiteDwarf', `${component} faded into a white dwarf`, at, out)
      r.names = { subject: component, adopted }
      return
    }
    if (pair && remnantId >= 0 && remnantId !== id && rec.letter === undefined) {
      this.splitPair(rec, remnantId, which, r, out)
      return
    }
    const before = displayName(rec)
    if (remnantId < 0) {
      this.end(rec, 'lost', `${before} was lost from view`, at, out)
      r.names = { subject: before, adopted }
      return
    }
    if (remnantId !== id) {
      this.repoint(rec, remnantId)
    }
    const end = stringExtra(r, 'end')
    if (flagExtra(r, 'supernova')) {
      this.addStory(rec, 'supernova', `${before} exploded`, at, out)
    }
    if (end === 'neutronStar') {
      this.addStory(rec, 'neutronStar', `${before} is now a pulsar`, at, out)
    } else if (end === 'blackHole') {
      this.addStory(rec, 'blackHole', `${before} collapsed into a black hole`, at, out)
    } else if (end === 'whiteDwarf') {
      this.addStory(rec, 'whiteDwarf', `${before} faded into a white dwarf`, at, out)
    }
    r.names = { subject: before, remnant: displayName(rec), adopted }
  }

  private splitPair(rec: NameRecord, remnantId: number, which: number, r: FeedRecord, out: BookChange[]): void {
    const at: At = { time: r.time, x: r.x, y: r.y }
    const deadLetter = letterOf(which)
    const survivorLetter = letterOf(1 - which)
    const base = rec.given ?? rec.auto
    const adopted = adoptedOf(rec)
    const remnant: NameRecord = {
      key: remnantId,
      origin: rec.origin,
      auto: rec.auto,
      letter: deadLetter,
      body: remnantId,
      bornAt: at.time,
      swallowed: [],
      swallowedCount: 0,
      story: rec.story.map((entry) => ({ ...entry })),
    }
    if (rec.given !== undefined) {
      remnant.given = rec.given
      remnant.givenShared = true
    }
    if (rec.adoptedAt !== undefined) {
      remnant.adoptedAt = rec.adoptedAt
    }
    this.pending.delete(remnantId)
    this.byKey.set(remnantId, remnant)
    this.byBody.set(remnantId, remnantId)
    rec.letter = survivorLetter
    if (rec.given !== undefined) {
      rec.givenShared = true
    }
    this.addStory(rec, 'pairSplit', `${base} ${survivorLetter} lost its partner`, at, out)
    this.addStory(remnant, 'supernova', `${base} ${deadLetter} exploded`, at, out)
    r.names = {
      subject: `${base} ${deadLetter}`,
      remnant: displayName(remnant),
      other: displayName(rec),
      adopted,
    }
  }

  private onCollision(r: FeedRecord, out: BookChange[]): void {
    const aId = r.subjectId
    const bId = r.otherId
    const at: At = { time: r.time, x: r.x, y: r.y }
    const recA = this.recordOfBody(aId)
    const recB = this.recordOfBody(bId)
    const nameA = recA === undefined ? undefined : displayName(recA)
    const nameB = recB === undefined ? undefined : displayName(recB)
    const remnantId = numberExtra(r, 'remnantId') ?? -1
    const remnantKind = numberExtra(r, 'remnantKind') ?? -1
    const heavyId = numberExtra(r, 'heavyId') ?? aId
    const names: FeedNames = { subject: nameA, other: nameB, adopted: adoptedOf(recA, recB) }
    r.names = names
    if (remnantId < 0 || !STAR_LIKE.has(remnantKind)) {
      names.outcome = 'scattered'
      if (recA !== undefined) {
        this.end(recA, 'scattered', `${nameA} collided with ${nameB ?? 'another star'} and scattered`, at, out, { by: nameB })
      }
      if (recB !== undefined) {
        this.end(recB, 'scattered', `${nameB} collided with ${nameA ?? 'another star'} and scattered`, at, out, { by: nameA })
      }
      return
    }
    const win = this.pickWinner(recA, recB, heavyId === aId)
    if (win === undefined) {
      this.ensure(remnantId, at.time, at.x, at.y)
      return
    }
    names.winner = win === recA ? 'subject' : 'other'
    names.outcome = 'absorbs'
    const lose = win === recA ? recB : recA
    this.absorb(win, lose, remnantId, at, out)
    names.remnant = displayName(win)
  }

  private onCapture(r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
    const holeId = r.subjectId
    const starId = r.otherId
    const at: At = { time: r.time, x: r.x, y: r.y }
    const tidal = isDisruption(flagExtra(r, 'tidal'), ctx.massOf(holeId))
    const hole = this.ensure(holeId, at.time, at.x, at.y)
    const star = this.recordOfBody(starId)
    const label = this.holeLabel(holeId, ctx) ?? displayName(hole)
    const starName = star === undefined ? undefined : displayName(star)
    r.names = {
      subject: displayName(hole),
      other: starName,
      hole: label,
      winner: 'subject',
      outcome: tidal ? 'torn' : 'swallowed',
      adopted: adoptedOf(hole, star),
    }
    if (star !== undefined && starName !== undefined) {
      this.end(star, tidal ? 'torn' : 'swallowed', `${starName} was ${tidal ? 'torn apart by' : 'swallowed by'} ${label}`, at, out, { by: label })
      this.remember(hole, starName)
    }
  }

  private onHolesMerged(r: FeedRecord, out: BookChange[]): void {
    const keep = this.ensure(r.subjectId, r.time, r.x, r.y)
    const lost = this.recordOfBody(r.otherId)
    this.mergeCompact(r, r.subjectId, keep, lost, out)
  }

  private onCompact(input: BookInput, ctx: BookContext, out: BookChange[]): void {
    const parts = compactPartsOf(input)
    const at: At = { time: parts.time, x: parts.x, y: parts.y }
    if (parts.keepKind === Kind.BlackHole) {
      const hole = this.ensure(parts.keepId, at.time, at.x, at.y)
      const victim = this.recordOfBody(parts.lostId)
      const label = this.holeLabel(parts.keepId, ctx) ?? displayName(hole)
      const victimName = victim === undefined ? undefined : displayName(victim)
      input.names = {
        subject: displayName(hole),
        other: victimName,
        hole: label,
        winner: 'subject',
        outcome: 'swallowed',
        adopted: adoptedOf(hole, victim),
      }
      if (victim !== undefined && victimName !== undefined) {
        this.end(victim, 'swallowed', `${victimName} was swallowed by ${label}`, at, out, { by: label })
        this.remember(hole, victimName)
      }
      return
    }
    const keep = this.ensure(parts.keepId, at.time, at.x, at.y)
    const lost = this.recordOfBody(parts.lostId)
    this.mergeCompact(input, parts.keepId, keep, lost, out)
  }

  private mergeCompact(
    r: BookInput,
    keepId: number,
    keep: NameRecord,
    lost: NameRecord | undefined,
    out: BookChange[],
  ): void {
    const at: At = { time: r.time, x: r.x, y: r.y }
    const win = this.pickWinner(keep, lost, true)
    const names: FeedNames = {
      subject: displayName(keep),
      other: lost === undefined ? undefined : displayName(lost),
      winner: win === keep ? 'subject' : 'other',
      outcome: 'absorbs',
      adopted: adoptedOf(keep, lost),
    }
    r.names = names
    if (win === undefined) {
      return
    }
    const lose = win === keep ? lost : keep
    this.absorb(win, lose, keepId, at, out)
  }

  private onNova(r: FeedRecord, out: BookChange[]): void {
    const rec = this.recordOfBody(r.subjectId)
    if (rec === undefined) {
      r.names = {}
      return
    }
    r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
    if (r.value === 1 || r.value % 10 === 0) {
      this.addStory(rec, 'nova', `${displayName(rec)} flared as a nova`, { time: r.time, x: r.x, y: r.y }, out)
    }
  }

  private onPairBroken(r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
    const id = r.subjectId
    const typeIa = this.typeIaPending.delete(id)
    const rec = this.recordOfBody(id)
    if (rec === undefined) {
      r.names = {}
      return
    }
    const at: At = { time: r.time, x: r.x, y: r.y }
    const lost = numberExtra(r, 'lost')
    if (typeIa && lost !== undefined && rec.letter === undefined) {
      const base = rec.given ?? rec.auto
      const deadName = `${base} ${letterOf(lost)}`
      rec.letter = letterOf(1 - lost)
      if (rec.given !== undefined) {
        rec.givenShared = true
      }
      this.retire(deadName)
      this.addStory(rec, 'typeIa', `${deadName} ended in a Type Ia supernova`, at, out)
    }
    if (rec.letter !== undefined && rec.runawayFrom === undefined) {
      rec.runawayFrom = ctx.galaxyNameOfBody(id) ?? ''
    }
    r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
  }

  private absorb(win: NameRecord, lose: NameRecord | undefined, survivor: number, at: At, out: BookChange[]): void {
    const winName = displayName(win)
    if (lose !== undefined) {
      const loseName = displayName(lose)
      this.end(lose, 'mergedInto', `${loseName} merged into ${winName}`, at, out, {
        by: winName,
        intoKey: win.key,
        successor: survivor >= 0 ? survivor : undefined,
      })
      pushCapped(win.swallowed, loseName, SWALLOWED_CAP)
      win.swallowedCount++
      this.addStory(win, 'absorbed', `${winName} absorbed ${loseName}`, at, out)
    }
    if (survivor >= 0 && win.body !== survivor) {
      this.repoint(win, survivor)
    }
    win.letter = undefined
  }

  private pickWinner(a: NameRecord | undefined, b: NameRecord | undefined, heavyIsA: boolean): NameRecord | undefined {
    if (a === undefined) {
      return b
    }
    if (b === undefined) {
      return a
    }
    if (a.given !== undefined && b.given === undefined) {
      return a
    }
    if (b.given !== undefined && a.given === undefined) {
      return b
    }
    return heavyIsA ? a : b
  }

  private end(rec: NameRecord, kind: EndKind, text: string, at: At, out: BookChange[], link: EndLink = {}): void {
    const name = displayName(rec)
    rec.ended = { kind, time: at.time, x: at.x, y: at.y }
    if (rec.body !== null) {
      setCapped(this.endings, rec.body, text, RECENT_CAP)
    }
    if (link.by !== undefined) {
      rec.ended.by = link.by
    }
    if (link.intoKey !== undefined) {
      rec.ended.intoKey = link.intoKey
    }
    if (rec.body !== null) {
      const body = rec.body
      this.byBody.delete(body)
      setCapped(this.recent, body, name, RECENT_CAP)
      this.missingSince.delete(body)
      this.lastSeen.delete(body)
      if (link.successor !== undefined) {
        this.link(body, link.successor)
      }
      rec.body = null
    }
    this.retire(name)
    this.addStory(rec, kind, text, at, out)
    if (rec.adoptedAt === undefined) {
      this.byKey.delete(rec.key)
    }
  }

  private repoint(rec: NameRecord, body: number): void {
    if (rec.body !== null) {
      this.byBody.delete(rec.body)
      this.link(rec.body, body)
    }
    this.byBody.set(body, rec.key)
    rec.body = body
  }

  private link(from: number, to: number): void {
    if (from !== to) {
      setCapped(this.moved, from, to, MOVED_CAP)
    }
  }

  private ensure(id: number, now: number, x = 0, y = 0): NameRecord {
    const known = this.recordOfBody(id)
    if (known !== undefined) {
      return known
    }
    if (!warnedUnknown) {
      warnedUnknown = true
      console.warn(`names: body ${id} had no name record and was registered on sight`)
    }
    return this.birth(id, now, x, y, id)
  }

  private birth(key: number, now: number, x: number, y: number, origin: number): NameRecord {
    const pending = this.pending.get(key)
    const auto = this.allocate(key, pending?.name)
    this.bornCount++
    const rec: NameRecord = {
      key,
      origin,
      auto,
      body: key,
      bornAt: now,
      swallowed: [],
      swallowedCount: 0,
      story: [],
    }
    this.byKey.set(key, rec)
    this.byBody.set(key, key)
    if (pending !== undefined) {
      this.pending.delete(key)
      rec.given = pending.name
      rec.givenShared = pending.shared
      rec.adoptedAt = now
      this.addStory(rec, 'adopted', `You named this star ${pending.name}`, { time: now, x, y })
    }
    return rec
  }

  private allocate(id: number, ownName: string | undefined): string {
    const own = ownName?.toLowerCase()
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const tier: Tier = tierFor(attempt, this.shortUsed)
      const name = candidateName(this.seed, id, attempt, tier)
      if (isUsableName(name, this.used, own)) {
        this.claim(name, tier)
        return name
      }
    }
    return this.fallbackName(id)
  }

  private fallbackName(id: number): string {
    const stem = candidateName(this.seed, id, 0, 'deep')
    let n = this.bornCount
    let name = `${stem} ${n}`
    while (this.used.has(name.toLowerCase())) {
      n++
      name = `${stem} ${n}`
    }
    this.claim(name, 'deep')
    return name
  }

  private claim(name: string, tier: Tier): void {
    this.used.add(name.toLowerCase())
    if (tier === 'short') {
      this.shortUsed++
    }
  }

  private retire(name: string): void {
    this.retired.push(name)
    this.used.add(name.toLowerCase())
  }

  private reserveGiven(name: string): void {
    const lower = name.toLowerCase()
    this.used.add(lower)
    if (!this.everGiven.some((existing) => existing.toLowerCase() === lower)) {
      this.everGiven.push(name)
    }
  }

  private remember(hole: NameRecord, swallowedName: string): void {
    pushCapped(hole.swallowed, swallowedName, SWALLOWED_CAP)
    hole.swallowedCount++
  }

  private addStory(rec: NameRecord, kind: StoryKind, text: string, at: At, out?: BookChange[]): void {
    if (rec.adoptedAt === undefined) {
      return
    }
    const entry: StoryEntry = { kind, time: at.time, text, x: at.x, y: at.y }
    rec.story.push(entry)
    trimStory(rec.story)
    out?.push({ key: rec.key, name: displayName(rec), story: entry, ended: isEnding(kind) })
  }

  private holeLabel(holeId: number, ctx: BookContext): string | undefined {
    return ctx.heartTitleOf(holeId) ?? this.nameOfBody(holeId)
  }

  private planetNameOf(sysId: number, index: number, base: string): string | undefined {
    const spec = systemOfStar(this.seed, sysId).planets[index]
    if (spec === undefined) {
      return undefined
    }
    const cut = spec.name.lastIndexOf(' ')
    return `${base} ${cut < 0 ? spec.name : spec.name.slice(cut + 1)}`
  }

  private hostAdopted(sysId: number, ctx: BookContext): number | undefined {
    const host = ctx.hostOfSystem(sysId)
    return adoptedOf(host === undefined ? this.byKey.get(sysId) : this.recordOfBody(host))
  }

  private hostName(sysId: number, ctx: BookContext): string | undefined {
    const host = ctx.hostOfSystem(sysId)
    if (host !== undefined) {
      const name = this.baseOfBody(host)
      if (name !== undefined) {
        return name
      }
    }
    const rec = this.byKey.get(sysId)
    return rec === undefined ? undefined : rec.given ?? rec.auto
  }

  private ownNames(forKey: number): Set<string> {
    const own = new Set<string>()
    const rec = this.byKey.get(forKey)
    if (rec !== undefined) {
      own.add(rec.auto.toLowerCase())
      if (rec.given !== undefined) {
        own.add(rec.given.toLowerCase())
      }
      own.add(displayName(rec).toLowerCase())
    }
    return own
  }

  private nameTaken(lower: string, own: ReadonlySet<string>): boolean {
    if (own.has(lower)) {
      return false
    }
    if (this.used.has(lower)) {
      return true
    }
    for (const rec of this.byKey.values()) {
      if (rec.body !== null && displayName(rec).toLowerCase() === lower) {
        return true
      }
    }
    return false
  }

  private sweepMissing(present: ReadonlySet<number>, time: number, nowMs: number, out: BookChange[]): void {
    for (const [body, key] of [...this.byBody]) {
      if (present.has(body)) {
        this.missingSince.delete(body)
        continue
      }
      const since = this.missingSince.get(body)
      if (since === undefined) {
        this.missingSince.set(body, nowMs)
        continue
      }
      if (nowMs - since < LOST_AFTER_MS) {
        continue
      }
      this.missingSince.delete(body)
      const rec = this.byKey.get(key)
      if (rec === undefined) {
        continue
      }
      const at = this.lastSeen.get(body) ?? { x: 0, y: 0 }
      this.end(rec, 'lost', `${displayName(rec)} was lost from view`, { time, ...at }, out)
    }
  }
}
