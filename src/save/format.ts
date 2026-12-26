import type { Snapshot } from '../engine/snapshot'
import type { Fate } from '../features/fate'
import type { NameBookState } from '../names/book'
import { hash32 } from '../sim/rng'
import type { GalaxyChronicleState } from '../galaxies/chronicle'
import type { HaloPairsState } from '../galaxies/haloPairs'
import type { HeartTitlesState } from '../galaxies/heartLatch'
import type { GalaxyTrackerState } from '../galaxies/tracker'
import type { FeedLogState } from '../ui/feedPolicy'
import type { LateStoryState } from '../ui/lateEras'
import type { MilestonesState } from '../ui/milestones'
import type { RogueCausesState } from '../ui/rogueCauses'
import type { ToastPolicyState } from '../ui/toastPolicy'
import type { StoryState } from '../story/keep/storyState'
import type { FeedRecord } from '../worker/feed'
import type { HostSaveState } from '../worker/protocol'

export const SAVE_FORMAT = 2

export const DEFAULT_GOLDEN = '98891b391cf1ec95'
export const SIM_FINGERPRINT = DEFAULT_GOLDEN
export const RULES_VERSION = 32

/* The two ways to play one universe. */
export const GAME_MODES = ['story', 'explore'] as const
export type GameMode = (typeof GAME_MODES)[number]

export interface UniverseOptions {
  scale: number
  voidContrast: number
  spin: number | null
  fate: Fate
}

export const UNIVERSE_OPTION_KEYS: readonly (keyof UniverseOptions)[] = ['fate', 'scale', 'spin', 'voidContrast']

function hashText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = hash32(h, text.charCodeAt(i))
  }
  return h
}

export function universeKey(seed: number, options: UniverseOptions): string {
  const canonical = UNIVERSE_OPTION_KEYS.map((key) => options[key])
  return `${seed}.c${hashText(JSON.stringify(canonical)).toString(16).padStart(8, '0')}`
}

/* Whether a save was written by this version of the game. Any other is left alone: no save compatibility is owed before publishing. */
export function isCurrentSave({ format, rules }: { format: number; rules: number }): boolean {
  return format === SAVE_FORMAT && rules === RULES_VERSION
}

export interface SaveSummary {
  simTime: number
  epochTime: number
  stars: number
  galaxies: number
  habitable: number
  yourStars: number
  heading: string
}

export interface SaveIndexEntry {
  key: string
  seed: number
  options: UniverseOptions
  mode: GameMode
  savedAt: number
  steps: number
  format: number
  fingerprint: string
  rules: number
  summary: SaveSummary
}

export function entryOf(record: SaveIndexEntry): SaveIndexEntry {
  const { key, seed, options, mode, savedAt, steps, format, fingerprint, rules, summary } = record
  return { key, seed, options, mode, savedAt, steps, format, fingerprint, rules, summary }
}

export type SavedRef =
  | { kind: 'star'; id: number; was?: number[] }
  | { kind: 'planet'; id: number; planet: number }
  | { kind: 'moon'; id: number; planet: number; moon: number }

export interface PageState {
  names: NameBookState
  feed: FeedLogState
  pendingFeed: FeedRecord[]
  galaxies: GalaxyTrackerState
  milestones: MilestonesState
  toasts: ToastPolicyState
  rogueCauses: RogueCausesState
  view: { x: number; y: number; zoom: number; speed: number; selectedBody: number | null; following: boolean; planet?: { index: number; moon: number | null }; self?: true }
  chronicle: GalaxyChronicleState
  heartTitles: HeartTitlesState
  haloPairs: HaloPairsState
  lateStory: LateStoryState
  outsideZone: string[]
  /* A Story's ship; absent in Explore, and in a Story until she has come to a star. */
  story?: StoryState
  /* Absent while nothing is saved. */
  saved?: SavedRef[]
  /* LB-8's sparks: the keys earned on the page (app/handEarn.ts), absent while none is earned and no command is in flight. */
  /* `pending` (LB-127): the cost of a hand command still in the sim's queue when the save was written, present only then, so the budget does not show the full amount after a reload until it lands. */
  hand?: { earned: string[]; pending?: { seq: number; cost: number; key: string; target: string } }
}

export interface SavedPage extends SaveIndexEntry {
  page: PageState
}

export interface SaveRecord extends SavedPage {
  snapshot: Snapshot
  host: HostSaveState
}

/* A record as the store keeps it, with the simulation's half still packed (save/packed.ts). */
export interface StoredRecord extends SavedPage {
  packed: Blob
}
