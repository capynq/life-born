import { say } from './messages'
import { gameSecondsOfYears } from '../systems/star'
import type { CosmicClock } from './timeScale'
import type { StoryLook } from './scenes/look'

export type FeedTier = 'critical' | 'notable' | 'routine'

export type FeedFilter = 'critical' | 'notable' | 'all'

export type FeedSource = 'sim' | 'toast' | 'galaxy' | 'world'

export type PinKey = 'starBorn' | 'supernova' | 'galaxyFormed' | 'centralMerge' | 'habitableWorld' | 'metalRich' | 'rockyWorld' | 'firstLife' | 'firstMinds' | 'firstDisc' | 'firstMerger' | 'firstQuasar' | 'firstKilonova' | 'firstNova' | 'firstTidal' | 'firstGiant' | 'eraPeak' | 'eraWaning' | 'eraDim' | 'lastStar' | 'halfWorlds' | 'lastWorld' | 'endCrunch' | 'endRip' | 'endFreeze' | 'firstStarfarers' | 'firstContact' | 'firstMegastructure' | 'galaxyUnited' | 'firstCivLost'

export type SubjectKind = 'star' | 'planet' | 'system' | 'galaxy' | 'rogue' | 'none'

export type BurstKey = 'starBorn' | 'jet' | 'cap' | 'nova' | 'pair' | 'hole' | 'world'

export const FEED_FILTERS: readonly FeedFilter[] = ['critical', 'notable', 'all']

export const DEFAULT_FEED_FILTER: FeedFilter = 'notable'

export const FEED_CAPACITY = 400

export const BURST_WINDOW = 10

export const TIDAL_REPEAT_S = 300

export const TIER_MARK: Record<FeedTier, string> = { critical: '!!', notable: '!', routine: '·' }

export const ADOPTED_KEEP = 100

const GYR_GAME_S = gameSecondsOfYears(1e9)

export const LOSS_WINDOW_S = GYR_GAME_S

export const REPEAT_WINDOW_S = GYR_GAME_S

export const TIER_RANK: Record<FeedTier, number> = { routine: 0, notable: 1, critical: 2 }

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

export function burstText(burst: BurstKey, count: number, mixed: boolean): string {
  if (burst === 'nova' && !mixed) {
    return say('novaRepeat', count).text
  }
  return BURST_LABEL[burst](count)
}

export function passesFilter(filter: FeedFilter, tier: FeedTier): boolean {
  return TIER_RANK[tier] >= TIER_RANK[FILTER_FLOOR[filter]]
}

export function highestTier(...tiers: FeedTier[]): FeedTier {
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
  timeBase?(): CosmicClock
  bodyAt(id: number): BodyPoint | undefined
  hostStarOf(sysId: number): number | undefined
  planetThere?(starId: number, planetIndex: number): boolean
  systemHabitable(sysId: number): boolean
  galaxyAt(uid: number): { x: number; y: number } | undefined
  galaxyUid(name: string): number | undefined
  galaxyBornAt?(uid: number): number | undefined
  designation(starId: number): string
  planetName(starId: number, index: number): string
  /* A world by its life slot (systems/moons.ts): a planet's, a moon's or a rogue's own name; `hostId` is a rogue's own body id for a rogue. */
  worldName?(hostId: number, sysId: number, slot: number): string
  /* What a row's picture shows of its subject as it is now: a star's heat, a world's kind, warmth and seed. */
  lookOf?(subject: FeedSubject): StoryLook | undefined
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
  namesLater?: number | undefined
  story?: boolean | undefined
  adopted?: number | undefined
  loss?: boolean | undefined
  look?: StoryLook | undefined
  source: FeedSource
}

export type FocusTarget = Pick<FeedDraft, 'subject' | 'x' | 'y' | 'time'> & { lastX?: number | undefined; lastY?: number | undefined; lastT?: number | undefined }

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
