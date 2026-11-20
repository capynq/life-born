import { Kind } from '../sim/bodies'
import type { GalaxyEvent } from '../galaxies/tracker'
import { isDiscFamily } from '../galaxies/morphology'
import type { ChronicleEntry } from '../galaxies/chronicle'
import type { FeedRecord } from '../worker/feed'
import { formatAge, formatMagnitude } from './describe'
import { isDisruption } from '../systems/pairDisplay'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { DEATH_CLAUSE, planetLossMessage, say, type Message, type MessageKey } from './messages'
import type { BookChange } from '../names/book'
import { YEARS_PER_GAME_SECOND, formatYearsShort, yearsOf } from './timeScale'

export type FeedTier = 'critical' | 'notable' | 'routine'
export type FeedFilter = 'critical' | 'notable' | 'all'
export type FeedSource = 'sim' | 'toast' | 'galaxy' | 'world'
export type PinKey = 'starBorn' | 'supernova' | 'galaxyFormed' | 'centralMerge' | 'habitableWorld' | 'firstDisc' | 'firstMerger' | 'firstQuasar' | 'firstKilonova'
export type SubjectKind = 'star' | 'planet' | 'system' | 'galaxy' | 'rogue' | 'none'
export type BurstKey = 'starBorn' | 'jet' | 'cap' | 'nova' | 'pair' | 'hole' | 'world'

export const FEED_FILTERS: readonly FeedFilter[] = ['critical', 'notable', 'all']
export const DEFAULT_FEED_FILTER: FeedFilter = 'notable'
export const FEED_CAPACITY = 400
export const BURST_WINDOW = 10
export const TIDAL_REPEAT_S = 300
export const TIER_MARK: Record<FeedTier, string> = { critical: '!!', notable: '!', routine: '·' }
export const ADOPTED_KEEP = 100
const GYR_GAME_S = 1e9 / YEARS_PER_GAME_SECOND
export const LOSS_WINDOW_S = GYR_GAME_S
export const REPEAT_WINDOW_S = GYR_GAME_S

const TIER_RANK: Record<FeedTier, number> = { routine: 0, notable: 1, critical: 2 }
const FILTER_FLOOR: Record<FeedFilter, FeedTier> = { critical: 'critical', notable: 'notable', all: 'routine' }
const BURST_LABEL: Record<BurstKey, (count: number) => string> = {
  starBorn: (n) => `${n} stars ignite`,
  jet: (n) => `${n} black hole jets fire`,
  cap: (n) => say('gasRoomBurst', n).text,
  nova: (n) => say('novaBurst', n).text,
  pair: (n) => say('pairBursts', n).text,
  hole: (n) => say('holeMerges', n).text,
  world: (n) => say('habitableWorlds', n).text,
}

function burstText(burst: BurstKey, count: number, mixed: boolean): string {
  if (burst === 'nova' && !mixed) {
    return say('novaRepeat', count).text
  }
  return BURST_LABEL[burst](count)
}

export function passesFilter(filter: FeedFilter, tier: FeedTier): boolean {
  return TIER_RANK[tier] >= TIER_RANK[FILTER_FLOOR[filter]]
}

function highestTier(...tiers: FeedTier[]): FeedTier {
  return tiers.reduce((a, b) => (TIER_RANK[b] > TIER_RANK[a] ? b : a))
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
  mass?: number | undefined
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
  haloName(uid: number): string | undefined
  galaxyNameOfBody(id: number): string | undefined
}

export interface FeedDraft {
  tier: FeedTier
  text: string
  time: number
  subject: FeedSubject
  x?: number | undefined
  y?: number | undefined
  burst?: BurstKey | undefined
  firstKey?: string | undefined
  pin?: PinKey | undefined
  group?: string | undefined
  groupLabel?: string | undefined
  cause?: string | undefined
  tidalGalaxy?: string | undefined
  adopted?: number | undefined
  loss?: boolean | undefined
  source: FeedSource
}

export interface FeedEntry extends FeedDraft {
  id: number
  count: number
  gone: boolean
  mixed?: boolean | undefined
  pinned?: boolean | undefined
  since?: number | undefined
  repeatKey?: string | undefined
  lastX?: number | undefined
  lastT?: number | undefined
  lastY?: number | undefined
}

export function noSubject(): FeedSubject {
  return { kind: 'none', id: -1 }
}

interface RecordRule {
  tier: FeedTier
  when(r: FeedRecord, w: FeedWorld): boolean
}

function tidalOf(r: FeedRecord): boolean | undefined {
  return typeof r.extra?.tidal === 'boolean' ? r.extra.tidal : undefined
}

function tornRecord(r: FeedRecord, w: FeedWorld): boolean {
  return isDisruption(tidalOf(r), w.bodyAt(r.subjectId)?.mass)
}

const HEART_PREFIX = 'Heart of '

const RECORD_RULES: readonly RecordRule[] = [
  { tier: 'notable', when: (r) => r.type === 'starDied' && (r.extra?.end === 'blackHole' || r.extra?.supernova === true) },
  { tier: 'notable', when: (r) => r.type === 'typeIa' },
  { tier: 'critical', when: (r, w) => r.type === 'planetStripped' && w.systemHabitable(r.subjectId) },
  { tier: 'notable', when: (r, w) => r.type === 'blackHoleCapture' && tornRecord(r, w) },
  { tier: 'critical', when: (r) => r.type === 'holesMerged' && r.extra?.central === true },
  { tier: 'notable', when: (r, w) => (r.type === 'haloEncounter' || r.type === 'halosMerged') && haloPairNamed(r, w) },
  { tier: 'notable', when: (r) => r.type === 'quasarWind' },
]

function haloPairNamed(r: FeedRecord, w: FeedWorld): boolean {
  return w.haloName(r.subjectId) !== undefined && w.haloName(r.otherId) !== undefined
}

function haloPairText(key: 'haloEncounter' | 'haloMerged', r: FeedRecord, w: FeedWorld): string {
  const a = w.haloName(r.subjectId)
  const b = w.haloName(r.otherId)
  return a !== undefined && b !== undefined ? say(key, a, b).text : say('haloSmallJoin').text
}

export const GALAXY_TIER: Record<GalaxyEvent['type'], FeedTier> = {
  formed: 'notable',
  merged: 'critical',
  absorbed: 'routine',
  dispersed: 'routine',
}
export const WORLD_TIER: FeedTier = 'notable'
const PIN_TIER: Partial<Record<PinKey, FeedTier>> = { habitableWorld: 'critical' }

const STORY_KEYS: readonly MessageKey[] = [
  'yourStarGiant',
  'yourStarRemnant',
  'yourStarSupernova',
  'yourStarNova',
  'yourStarAbsorbs',
  'yourStarMerged',
  'yourStarScattered',
  'yourStarSwallowed',
  'yourStarTorn',
  'yourStarRunaway',
  'yourStarHeart',
  'yourStarLost',
  'starAdopted',
]
const LOGGED_BY_FEED: ReadonlySet<MessageKey> = new Set<MessageKey>([
  ...STORY_KEYS,
  'centralHolesMerge',
  'starCollision',
  'mergeBlackHole',
  'supernova',
  'whiteDwarf',
  'pulsar',
  'stellarBlackHole',
  'galaxyForms',
  'galaxyMerging',
  'galaxyDispersed',
  'temperateHabitable',
  'nova',
  'typeIa',
  'tidalDisruption',
  'firstNova',
  'firstTidal',
  'firstBinary',
  'galaxyBecomes',
  'galaxyBursts',
  'coreAwakens',
  'firstDisc',
  'firstMerger',
  'firstQuasar',
  'firstKilonova',
])
const TOAST_TIER: Partial<Record<MessageKey, FeedTier>> = { bang: 'notable', inflationEnd: 'notable', fateTurnaround: 'notable', fateRipGalaxies: 'notable', fateRipSystems: 'notable' }

export function tierOfRecord(r: FeedRecord, w: FeedWorld): FeedTier {
  for (const rule of RECORD_RULES) {
    if (rule.when(r, w)) {
      return rule.tier
    }
  }
  return 'routine'
}

function namedStory(r: FeedRecord, clause: string, fallback: string): string {
  const name = r.names?.subject
  return r.names?.adopted !== undefined && name !== undefined ? `${name} ${clause}` : fallback
}

function deathClause(r: FeedRecord): string {
  if (r.extra?.end === 'blackHole') {
    return DEATH_CLAUSE.blackHole
  }
  if (r.extra?.supernova === true) {
    return DEATH_CLAUSE.supernova
  }
  if (r.extra?.end === 'neutronStar') {
    return DEATH_CLAUSE.neutronStar
  }
  if (r.extra?.end === 'whiteDwarf') {
    return DEATH_CLAUSE.whiteDwarf
  }
  return DEATH_CLAUSE.plain
}

function deathText(r: FeedRecord, w: FeedWorld): string {
  const suns = formatMagnitude(r.value / GAME_MASS_PER_SUN)
  return `${r.names?.subject ?? w.designation(r.subjectId)} ${deathClause(r)} · from a ${suns} M☉ star`
}

function definiteHole(label: string): string {
  return label.startsWith(HEART_PREFIX) ? `The ${label}` : label
}

function collisionText(r: FeedRecord): string | undefined {
  const names = r.names
  if (names?.subject === undefined || names.other === undefined) {
    return undefined
  }
  if (names.outcome === 'absorbs' && names.winner !== undefined) {
    const winner = names.winner === 'subject' ? names.subject : names.other
    const loser = names.winner === 'subject' ? names.other : names.subject
    return say('starAbsorbs', winner, loser, r.extra?.remnantKind === Kind.BlackHole).text
  }
  if (names.outcome === 'scattered') {
    return say('starsCollide', names.subject, names.other).text
  }
  return undefined
}

function holeEventText(r: FeedRecord, torn: boolean): string | undefined {
  const hole = r.names?.hole
  const star = r.names?.other
  if (hole === undefined || star === undefined) {
    return undefined
  }
  return torn ? say('holeTearsNamed', definiteHole(hole), star).text : say('holeSwallowsNamed', definiteHole(hole), star).text
}

function compactText(r: FeedRecord): string {
  if (r.extra?.keepKind === Kind.BlackHole) {
    return holeEventText(r, false) ?? say('blackHoleSwallows').text
  }
  const names = r.names
  if (names?.subject !== undefined && names.other !== undefined && names.winner !== undefined) {
    const winner = names.winner === 'subject' ? names.subject : names.other
    const loser = names.winner === 'subject' ? names.other : names.subject
    return say('starAbsorbs', winner, loser, false).text
  }
  return say('compactAbsorbed').text
}

function starSubject(id: number): FeedSubject {
  return { kind: 'star', id }
}

export function describeRecord(r: FeedRecord, w: FeedWorld): { text: string; subject: FeedSubject; burst?: BurstKey } {
  switch (r.type) {
    case 'starBorn':
      return { text: say('starIgnites').text, subject: starSubject(r.subjectId), burst: 'starBorn' }
    case 'starDied':
      return { text: deathText(r, w), subject: r.otherId >= 0 ? starSubject(r.otherId) : noSubject() }
    case 'starCollision': {
      const remnant = r.extra?.remnantId
      const fallback = r.extra?.remnantKind === Kind.BlackHole ? say('mergeBlackHole').text : say('starCollision').text
      return { text: collisionText(r) ?? fallback, subject: typeof remnant === 'number' && remnant >= 0 ? starSubject(remnant) : noSubject() }
    }
    case 'blackHoleCapture': {
      const torn = tornRecord(r, w)
      const fallback = torn ? say('tidalDisruption', w.galaxyNameOfBody(r.subjectId)).text : say('blackHoleSwallows').text
      return { text: holeEventText(r, torn) ?? fallback, subject: starSubject(r.subjectId) }
    }
    case 'compactAbsorbed':
      return { text: compactText(r), subject: starSubject(r.subjectId) }
    case 'quasarWind':
      return { text: say('coreAwakens', w.galaxyNameOfBody(r.subjectId)).text, subject: starSubject(r.subjectId) }
    case 'blackHoleJet':
      return { text: say('blackHoleJet').text, subject: starSubject(r.subjectId), burst: 'jet' }
    case 'planetStripped': {
      const name = r.names?.planet ?? w.planetName(w.hostStarOf(r.subjectId) ?? r.subjectId, r.value)
      if (r.otherId >= 0 && w.bodyAt(r.otherId) !== undefined) {
        return { text: say('planetRogue', name).text, subject: { kind: 'rogue', id: r.otherId } }
      }
      const cause = r.extra?.cause
      return { text: planetLossMessage(name, typeof cause === 'string' ? cause : undefined).text, subject: { kind: 'system', id: r.subjectId, sysId: r.subjectId } }
    }
    case 'rogueAbsorbed': {
      const by = w.bodyAt(r.otherId)?.kind === Kind.BlackHole ? 'black hole' : 'star'
      return { text: say('rogueSwallowed', by).text, subject: { kind: 'rogue', id: r.subjectId } }
    }
    case 'capGrew':
      return { text: say('gasRoom', r.value).text, subject: noSubject(), burst: 'cap' }
    case 'nova':
      return { text: namedStory(r, 'flares as a nova', say('nova').text), subject: starSubject(r.subjectId), burst: 'nova' }
    case 'typeIa':
      return { text: namedStory(r, 'ends in a Type Ia supernova', say('typeIa').text), subject: starSubject(r.subjectId) }
    case 'pairBroken':
      return { text: namedStory(r, 'comes apart from its partner', say('pairBroken').text), subject: starSubject(r.subjectId), burst: 'pair' }
    case 'haloEncounter':
      return { text: haloPairText('haloEncounter', r, w), subject: noSubject() }
    case 'halosMerged':
      return { text: haloPairText('haloMerged', r, w), subject: noSubject() }
    case 'holesMerged': {
      if (r.extra?.central === true) {
        return { text: say('centralHolesMerge', w.galaxyNameOfBody(r.subjectId), w.galaxyNameOfBody(r.otherId)).text, subject: starSubject(r.subjectId) }
      }
      return { text: say('holeMerge').text, subject: starSubject(r.subjectId), burst: 'hole' }
    }
  }
}

function systemOfRecord(r: FeedRecord): number {
  const sysId = r.extra?.sysId
  return typeof sysId === 'number' ? sysId : r.subjectId
}

function pinOfRecord(r: FeedRecord): PinKey | undefined {
  switch (r.type) {
    case 'starBorn':
      return 'starBorn'
    case 'starDied':
      return r.extra?.supernova === true ? 'supernova' : undefined
    case 'holesMerged':
      return r.extra?.central === true ? 'centralMerge' : undefined
    case 'quasarWind':
      return 'firstQuasar'
    default:
      return undefined
  }
}

function tidalGalaxyOf(r: FeedRecord, w: FeedWorld): string | undefined {
  if (r.type !== 'blackHoleCapture' || !tornRecord(r, w)) {
    return undefined
  }
  return w.galaxyNameOfBody(r.subjectId)
}

function lossGroupOf(r: FeedRecord, w: FeedWorld): Pick<FeedDraft, 'group' | 'groupLabel' | 'cause' | 'loss'> {
  if (r.type !== 'planetStripped') {
    return {}
  }
  const cause = r.extra?.cause
  const base = { loss: true, cause: typeof cause === 'string' ? cause : undefined }
  if (w.systemHabitable(r.subjectId) || r.names?.adopted !== undefined) {
    return base
  }
  const galaxy = w.galaxyNameOfBody(r.subjectId)
  return { ...base, group: `loss:${galaxy ?? ''}`, groupLabel: galaxy }
}

export function recordDraft(r: FeedRecord, w: FeedWorld): FeedDraft {
  const made = describeRecord(r, w)
  return {
    tier: tierOfRecord(r, w),
    text: made.text,
    subject: made.subject,
    burst: made.burst,
    firstKey: r.type === 'nova' ? `nova:${systemOfRecord(r)}` : undefined,
    pin: pinOfRecord(r),
    ...lossGroupOf(r, w),
    tidalGalaxy: tidalGalaxyOf(r, w),
    adopted: r.names?.adopted,
    time: r.time,
    x: r.x,
    y: r.y,
    source: 'sim',
  }
}

export function storyDraft(change: BookChange, body: number | null): FeedDraft {
  return {
    tier: 'notable',
    text: change.story.text,
    time: change.story.time,
    subject: body === null ? noSubject() : starSubject(body),
    x: change.story.x,
    y: change.story.y,
    adopted: change.key,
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
      return { ...galaxyFeed(GALAXY_TIER.formed, say('galaxyForms', e.name).text, w.galaxyUid(e.name), w), pin: 'galaxyFormed' }
    case 'merged':
      return { ...galaxyFeed(GALAXY_TIER.merged, say('galaxyMerging', e.into, e.absorbed).text, w.galaxyUid(e.into), w), pin: 'firstMerger' }
    case 'absorbed':
      return galaxyFeed(GALAXY_TIER.absorbed, say('galaxyAbsorbs', e.into).text, w.galaxyUid(e.into), w)
    case 'dispersed':
      return galaxyFeed(GALAXY_TIER.dispersed, say('galaxyDispersed', e.name).text, undefined, w)
  }
}

export function chronicleDraft(entry: ChronicleEntry, w: FeedWorld): FeedDraft | null {
  if (entry.kind === 'type') {
    const disc = isDiscFamily(entry.to)
    return {
      ...galaxyFeed(disc ? 'notable' : 'routine', say('galaxyBecomes', entry.name, entry.to).text, entry.uid, w),
      time: entry.time,
      pin: disc ? 'firstDisc' : undefined,
    }
  }
  if (entry.kind === 'burst') {
    return { ...galaxyFeed('routine', say('galaxyBursts', entry.name).text, entry.uid, w), time: entry.time }
  }
  return null
}

export function chronicleDrafts(entries: readonly ChronicleEntry[], w: FeedWorld): FeedDraft[] {
  const drafts: FeedDraft[] = []
  for (const entry of entries) {
    const draft = chronicleDraft(entry, w)
    if (draft !== null) {
      drafts.push(draft)
    }
  }
  return drafts
}

export function toastDraft(message: Message, time: number): FeedDraft | null {
  if (LOGGED_BY_FEED.has(message.key)) {
    return null
  }
  return { tier: TOAST_TIER[message.key] ?? 'routine', text: message.text, time, subject: noSubject(), source: 'toast' }
}

export function worldDraft(planetName: string, sysId: number, planetIndex: number, x: number, y: number, time: number): FeedDraft {
  return {
    tier: WORLD_TIER,
    text: say('habitableWorld', planetName).text,
    time,
    subject: { kind: 'planet', id: sysId, sysId, planetIndex },
    x,
    y,
    burst: 'world',
    pin: 'habitableWorld',
    source: 'world',
  }
}

function repeatKeyOf(draft: FeedDraft): string | undefined {
  const plain = draft.pin === undefined && draft.adopted === undefined && draft.burst === undefined && draft.group === undefined && draft.tidalGalaxy === undefined
  return plain ? draft.text : undefined
}

function countsForBadge(e: FeedEntry): boolean {
  return e.loss !== true && (e.pinned === true || e.adopted !== undefined || passesFilter(DEFAULT_FEED_FILTER, e.tier))
}

function lostSpanText(span: number): string {
  const years = yearsOf(span)
  if (years >= 1e9) {
    return 'Gyr'
  }
  if (years < 1e6) {
    return 'Myr'
  }
  return formatYearsShort(years)
}

export interface FeedLogState {
  items: FeedEntry[]
  nextId: number
  seenKeys: string[]
  tidalNotableAt: [string, number][]
  unreadCount: number
  opened: boolean
}

function copyEntry(e: FeedEntry): FeedEntry {
  return { ...e, subject: { ...e.subject } }
}

export class FeedLog {
  private readonly items: FeedEntry[] = []
  private nextId = 1
  private readonly seenKeys = new Set<string>()
  private readonly tidalNotableAt = new Map<string, number>()
  private unreadCount = 0
  private opened = false

  constructor(private readonly capacity = FEED_CAPACITY) {}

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
    this.items.splice(0, this.items.length, ...state.items.map(copyEntry))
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
    const entry: FeedEntry = {
      ...draft,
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
    const evictable = (e: FeedEntry): boolean => e.pinned !== true && e.adopted === undefined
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
    entry.lastT = w.now()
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
export const WORLD_ANNOUNCE_CAP = 4096

export interface WorldCandidateLike {
  id: number
  bestIndex: number
}

export class WorldWatch {
  private known: Set<number> | null = null
  private readonly announced = new Map<number, number>()
  private nextAt = Number.NEGATIVE_INFINITY

  get tracked(): number {
    return this.announced.size
  }

  observe(candidates: readonly WorldCandidateLike[], at: number): WorldCandidateLike[] {
    if (at < this.nextAt) {
      return []
    }
    this.nextAt = at + WORLD_CHECK_MS
    this.forgetExpired(at)
    const fresh: WorldCandidateLike[] = []
    if (this.known !== null) {
      for (const c of candidates) {
        const last = this.announced.get(c.id)
        if (!this.known.has(c.id) && (last === undefined || at - last >= WORLD_COOLDOWN_MS)) {
          fresh.push({ id: c.id, bestIndex: c.bestIndex })
          this.remember(c.id, at)
        }
      }
    }
    this.known = new Set(candidates.map((c) => c.id))
    return fresh
  }

  private forgetExpired(at: number): void {
    for (const [id, last] of this.announced) {
      if (at - last >= WORLD_COOLDOWN_MS) {
        this.announced.delete(id)
      }
    }
  }

  private remember(id: number, at: number): void {
    this.announced.delete(id)
    this.announced.set(id, at)
    while (this.announced.size > WORLD_ANNOUNCE_CAP) {
      const oldest = this.announced.keys().next()
      if (oldest.done === true) {
        return
      }
      this.announced.delete(oldest.value)
    }
  }
}

export function stampOf(time: number): string {
  return formatAge(time)
}
