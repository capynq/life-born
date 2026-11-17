import { Kind } from '../sim/bodies'
import type { GalaxyEvent } from '../galaxies/tracker'
import type { FeedRecord } from '../worker/feed'

export type FeedTier = 'critical' | 'notable' | 'routine'
export type FeedFilter = 'critical' | 'notable' | 'all'
export type FeedSource = 'sim' | 'toast' | 'galaxy' | 'world'
export type SubjectKind = 'star' | 'planet' | 'system' | 'galaxy' | 'rogue' | 'none'
export type BurstKey = 'starBorn' | 'jet' | 'cap'

export const FEED_FILTERS: readonly FeedFilter[] = ['critical', 'notable', 'all']
export const FEED_CAPACITY = 400
export const BURST_WINDOW = 10
export const TIER_MARK: Record<FeedTier, string> = { critical: '!!', notable: '!', routine: '·' }

const TIER_RANK: Record<FeedTier, number> = { routine: 0, notable: 1, critical: 2 }
const FILTER_FLOOR: Record<FeedFilter, FeedTier> = { critical: 'critical', notable: 'notable', all: 'routine' }
const BURST_LABEL: Record<BurstKey, (count: number) => string> = {
  starBorn: (n) => `${n} stars ignited`,
  jet: (n) => `${n} black hole jets fired`,
  cap: (n) => `Dust cap grew ${n} times`,
}

export function passesFilter(filter: FeedFilter, tier: FeedTier): boolean {
  return TIER_RANK[tier] >= TIER_RANK[FILTER_FLOOR[filter]]
}

export interface FeedSubject {
  kind: SubjectKind
  id: number
  sysId?: number | undefined
  planetIndex?: number | undefined
  uid?: number | undefined
}

export interface BodyPoint {
  x: number
  y: number
  kind: number
  sysId: number
}

export interface FeedWorld {
  now(): number
  bodyAt(id: number): BodyPoint | undefined
  hostStarOf(sysId: number): number | undefined
  systemHabitable(sysId: number): boolean
  galaxyAt(uid: number): { x: number; y: number } | undefined
  galaxyUid(name: string): number | undefined
  designation(starId: number): string
  planetName(starId: number, index: number): string
}

export interface FeedDraft {
  tier: FeedTier
  text: string
  time: number
  subject: FeedSubject
  x?: number | undefined
  y?: number | undefined
  burst?: BurstKey | undefined
  source: FeedSource
}

export interface FeedEntry extends FeedDraft {
  id: number
  count: number
  gone: boolean
  lastX?: number | undefined
  lastY?: number | undefined
}

export function noSubject(): FeedSubject {
  return { kind: 'none', id: -1 }
}

function isStellar(kind: number | undefined): boolean {
  return kind === Kind.Star || kind === Kind.BlackHole
}

interface RecordRule {
  tier: FeedTier
  when(r: FeedRecord, w: FeedWorld): boolean
}

const RECORD_RULES: readonly RecordRule[] = [
  { tier: 'critical', when: (r) => r.type === 'starDied' && (r.extra?.end === 'blackHole' || r.extra?.supernova === true) },
  { tier: 'critical', when: (r) => r.type === 'blackHoleCapture' },
  { tier: 'critical', when: (r, w) => r.type === 'planetStripped' && w.systemHabitable(r.subjectId) },
  { tier: 'notable', when: (r) => r.type === 'starDied' || r.type === 'starCollision' || r.type === 'planetStripped' },
  { tier: 'notable', when: (r, w) => r.type === 'rogueAbsorbed' && isStellar(w.bodyAt(r.otherId)?.kind) },
]

export const GALAXY_TIER: Record<GalaxyEvent['type'], FeedTier> = { formed: 'notable', merged: 'critical', dispersed: 'routine' }
export const WORLD_TIER: FeedTier = 'critical'

const TOAST_SKIP: readonly RegExp[] = [
  /stars have been born/,
  /First star ignited/,
  /supernovae so far/,
  /Supernova!/,
  /pulsar is born/,
  /collapsed into a black hole/,
  /faded into a white dwarf/,
  /black hole is born/,
  /collided/,
  /Dust cap grew/,
  /galaxy has formed/,
  /are merging/,
  /has dispersed/,
  /temperate world/,
]
const TOAST_TIER: readonly { match: RegExp; tier: FeedTier }[] = [{ match: /Big Bang|Inflation ends/, tier: 'notable' }]

export function tierOfRecord(r: FeedRecord, w: FeedWorld): FeedTier {
  for (const rule of RECORD_RULES) {
    if (rule.when(r, w)) {
      return rule.tier
    }
  }
  return 'routine'
}

function deathText(r: FeedRecord): string {
  if (r.extra?.end === 'blackHole') {
    return 'A star collapses into a black hole'
  }
  if (r.extra?.supernova === true) {
    return 'Supernova — a massive star explodes'
  }
  if (r.extra?.end === 'neutronStar') {
    return 'A pulsar is born'
  }
  if (r.extra?.end === 'whiteDwarf') {
    return 'A star fades into a white dwarf'
  }
  return 'A star dies'
}

function starSubject(id: number): FeedSubject {
  return { kind: 'star', id }
}

export function describeRecord(r: FeedRecord, w: FeedWorld): { text: string; subject: FeedSubject; burst?: BurstKey } {
  switch (r.type) {
    case 'starBorn':
      return { text: 'A star ignites', subject: starSubject(r.subjectId), burst: 'starBorn' }
    case 'starDied':
      return { text: deathText(r), subject: r.otherId >= 0 ? starSubject(r.otherId) : noSubject() }
    case 'starCollision': {
      const remnant = r.extra?.remnantId
      const text = r.extra?.remnantKind === Kind.BlackHole ? 'Two stars merge into a black hole' : 'Two stars collide'
      return { text, subject: typeof remnant === 'number' && remnant >= 0 ? starSubject(remnant) : noSubject() }
    }
    case 'blackHoleCapture':
      return { text: 'A black hole swallows a star', subject: starSubject(r.subjectId) }
    case 'blackHoleJet':
      return { text: 'A black hole jet fires', subject: starSubject(r.subjectId), burst: 'jet' }
    case 'planetStripped': {
      const name = w.planetName(w.hostStarOf(r.subjectId) ?? r.subjectId, r.value)
      const rogue = r.otherId >= 0 && w.bodyAt(r.otherId) !== undefined
      const subject: FeedSubject = rogue ? { kind: 'rogue', id: r.otherId } : { kind: 'system', id: r.subjectId, sysId: r.subjectId }
      return { text: `Planet ${name} torn loose from its star`, subject }
    }
    case 'rogueAbsorbed': {
      const by = w.bodyAt(r.otherId)?.kind === Kind.BlackHole ? 'black hole' : 'star'
      return { text: `A rogue planet is swallowed by a ${by}`, subject: { kind: 'rogue', id: r.subjectId } }
    }
    case 'capGrew':
      return { text: `Dust cap grows to ${r.value}`, subject: noSubject(), burst: 'cap' }
  }
}

export function recordDraft(r: FeedRecord, w: FeedWorld): FeedDraft {
  const made = describeRecord(r, w)
  return {
    tier: tierOfRecord(r, w),
    text: made.text,
    subject: made.subject,
    burst: made.burst,
    time: r.time,
    x: r.x,
    y: r.y,
    source: 'sim',
  }
}

function galaxyFeed(tier: FeedTier, text: string, uid: number | undefined, w: FeedWorld): FeedDraft {
  const at = uid === undefined ? undefined : w.galaxyAt(uid)
  return {
    tier,
    text,
    time: w.now(),
    subject: uid === undefined ? noSubject() : { kind: 'galaxy', id: uid, uid },
    x: at?.x,
    y: at?.y,
    source: 'galaxy',
  }
}

export function galaxyDraft(e: GalaxyEvent, w: FeedWorld): FeedDraft {
  switch (e.type) {
    case 'formed':
      return galaxyFeed(GALAXY_TIER.formed, `A galaxy has formed — ${e.name}`, w.galaxyUid(e.name), w)
    case 'merged':
      return galaxyFeed(GALAXY_TIER.merged, `${e.into} and ${e.absorbed} are merging`, w.galaxyUid(e.into), w)
    case 'dispersed':
      return galaxyFeed(GALAXY_TIER.dispersed, `${e.name} has dispersed`, undefined, w)
  }
}

export function toastDraft(text: string, time: number): FeedDraft | null {
  if (TOAST_SKIP.some((re) => re.test(text))) {
    return null
  }
  const hit = TOAST_TIER.find((rule) => rule.match.test(text))
  return { tier: hit?.tier ?? 'routine', text, time, subject: noSubject(), source: 'toast' }
}

export function worldDraft(planetName: string, sysId: number, planetIndex: number, x: number, y: number, time: number): FeedDraft {
  return {
    tier: WORLD_TIER,
    text: `A habitable world appeared: ${planetName}`,
    time,
    subject: { kind: 'planet', id: sysId, sysId, planetIndex },
    x,
    y,
    source: 'world',
  }
}

export class FeedLog {
  private readonly items: FeedEntry[] = []
  private nextId = 1
  private unreadCount = 0
  private opened = false

  constructor(private readonly capacity = FEED_CAPACITY) {}

  get entries(): readonly FeedEntry[] {
    return this.items
  }

  get unread(): number {
    return this.unreadCount
  }

  setOpen(open: boolean): void {
    this.opened = open
    if (open) {
      this.unreadCount = 0
    }
  }

  visible(filter: FeedFilter): FeedEntry[] {
    return this.items.filter((e) => passesFilter(filter, e.tier)).reverse()
  }

  push(draft: FeedDraft): FeedEntry {
    if (draft.burst !== undefined) {
      const merged = this.merge(draft, draft.burst)
      if (merged !== null) {
        return merged
      }
    }
    const entry: FeedEntry = {
      ...draft,
      subject: { ...draft.subject },
      id: this.nextId++,
      count: 1,
      gone: false,
      lastX: draft.subject.kind === 'none' ? undefined : draft.x,
      lastY: draft.subject.kind === 'none' ? undefined : draft.y,
    }
    this.items.push(entry)
    if (entry.tier === 'critical' && !this.opened) {
      this.unreadCount++
    }
    this.evict()
    return entry
  }

  private merge(draft: FeedDraft, burst: BurstKey): FeedEntry | null {
    let index = -1
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].burst === burst) {
        index = i
        break
      }
    }
    if (index < 0 || Math.abs(draft.time - this.items[index].time) > BURST_WINDOW) {
      return null
    }
    const prev = this.items[index]
    this.items.splice(index, 1)
    const count = prev.count + 1
    const hasSubject = draft.subject.kind !== 'none'
    const entry: FeedEntry = {
      ...prev,
      text: BURST_LABEL[burst](count),
      time: draft.time,
      count,
      subject: { ...draft.subject },
      gone: false,
      lastX: hasSubject ? draft.x : prev.lastX,
      lastY: hasSubject ? draft.y : prev.lastY,
    }
    this.items.push(entry)
    return entry
  }

  private evict(): void {
    while (this.items.length > this.capacity) {
      this.items.splice(this.victimIndex(), 1)
    }
  }

  private victimIndex(): number {
    const routine = this.items.findIndex((e) => e.tier === 'routine')
    if (routine >= 0) {
      return routine
    }
    const notable = this.items.findIndex((e) => e.tier === 'notable')
    return notable >= 0 ? notable : 0
  }
}

export interface Resolution {
  present: boolean
  starId?: number | undefined
  x?: number | undefined
  y?: number | undefined
}

function bodyResolution(id: number, w: FeedWorld): Resolution {
  const b = w.bodyAt(id)
  return b === undefined ? { present: false } : { present: true, starId: id, x: b.x, y: b.y }
}

export function resolveSubject(subject: FeedSubject, w: FeedWorld): Resolution {
  switch (subject.kind) {
    case 'none':
      return { present: false }
    case 'galaxy': {
      const at = subject.uid === undefined ? undefined : w.galaxyAt(subject.uid)
      return at === undefined ? { present: false } : { present: true, x: at.x, y: at.y }
    }
    case 'star':
    case 'rogue':
      return bodyResolution(subject.id, w)
    case 'system':
    case 'planet': {
      const host = w.hostStarOf(subject.sysId ?? subject.id)
      return host === undefined ? { present: false } : bodyResolution(host, w)
    }
  }
}

export function refreshEntry(entry: FeedEntry, w: FeedWorld): Resolution {
  if (entry.subject.kind === 'none') {
    return { present: false }
  }
  const r = resolveSubject(entry.subject, w)
  entry.gone = !r.present
  if (r.x !== undefined && r.y !== undefined) {
    entry.lastX = r.x
    entry.lastY = r.y
  }
  return r
}

export interface StarColumns {
  count: number
  kind: ArrayLike<number>
  id: ArrayLike<number>
  sysId: ArrayLike<number>
}

export function findHostStar(cols: StarColumns, sysId: number): number | undefined {
  let fallback: number | undefined
  for (let i = 0; i < cols.count; i++) {
    if (cols.kind[i] !== Kind.Star) {
      continue
    }
    if (cols.sysId[i] === sysId) {
      return cols.id[i]
    }
    if (fallback === undefined && cols.id[i] === sysId) {
      fallback = cols.id[i]
    }
  }
  return fallback
}

export const WORLD_CHECK_MS = 1000
export const WORLD_COOLDOWN_MS = 60000

export interface WorldCandidateLike {
  id: number
  bestIndex: number
}

export class WorldWatch {
  private known: Set<number> | null = null
  private readonly announced = new Map<number, number>()
  private nextAt = Number.NEGATIVE_INFINITY

  observe(candidates: readonly WorldCandidateLike[], at: number): WorldCandidateLike[] {
    if (at < this.nextAt) {
      return []
    }
    this.nextAt = at + WORLD_CHECK_MS
    const fresh: WorldCandidateLike[] = []
    if (this.known !== null) {
      for (const c of candidates) {
        const last = this.announced.get(c.id)
        if (!this.known.has(c.id) && (last === undefined || at - last >= WORLD_COOLDOWN_MS)) {
          fresh.push({ id: c.id, bestIndex: c.bestIndex })
          this.announced.set(c.id, at)
        }
      }
    }
    this.known = new Set(candidates.map((c) => c.id))
    return fresh
  }
}

export function stampOf(time: number): string {
  const total = Math.max(0, Math.floor(time))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `T ${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
