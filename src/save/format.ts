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
import type { FeedRecord } from '../worker/feed'
import type { HostSaveState } from '../worker/protocol'
import type { AwayTally } from './away'

export const SAVE_FORMAT = 1

export const DEFAULT_GOLDEN = '8aaa01fba91ad467'
export const HALOS_OFF_GOLDEN = 'd3756da04c0e22ac'
export const SIM_FINGERPRINT = `${DEFAULT_GOLDEN}.${HALOS_OFF_GOLDEN}`
export const RULES_VERSION = 5

export type GalaxyModel = 'classic' | 'a'

export interface UniverseOptions {
  scale: number
  voidContrast: number
  binaries: boolean
  halos: boolean
  smbh: boolean
  keepBirthMass: boolean
  envelopeEscapes: boolean
  bhRule: 'vent' | 'decline'
  spin: number | null
  quasar?: boolean
  cosmos: boolean
  fate: Fate
  galaxy?: GalaxyModel
}

export const UNIVERSE_OPTION_KEYS: readonly (keyof UniverseOptions)[] = [
  'binaries',
  'bhRule',
  'cosmos',
  'envelopeEscapes',
  'fate',
  'galaxy',
  'halos',
  'keepBirthMass',
  'quasar',
  'scale',
  'smbh',
  'spin',
  'voidContrast',
]

function hashText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = hash32(h, text.charCodeAt(i))
  }
  return h
}

export function universeKey(seed: number, options: UniverseOptions): string {
  const canonical: Record<string, unknown> = {}
  for (const key of [...UNIVERSE_OPTION_KEYS].sort()) {
    if (key === 'cosmos' || key === 'fate' || (key === 'galaxy' && (options.galaxy ?? 'a') === 'a') || (key === 'quasar' && options.quasar === false)) {
      continue
    }
    canonical[key] = options[key]
  }
  if (options.cosmos && options.fate !== 'lambda') {
    canonical.fate = options.fate
  }
  const digest = hashText(JSON.stringify(canonical)).toString(16).padStart(8, '0')
  return options.cosmos ? `${seed}.c${digest}` : `${seed}.${digest}`
}

/* Saves before rules 2 were all galaxy classic, and their keys left galaxy out. Under the flip they name galaxy A, so the key stays the same. Saves before rules 5 may carry the planets and metals options, which no longer exist: they continue with real-time planets and the metal rule, and the fields are dropped. */
export function optionsAtRules(options: UniverseOptions, rules: number | undefined): UniverseOptions {
  const version = rules ?? 1
  const galaxyAt = version < 2 && (options.galaxy ?? 'classic') === 'classic' ? { ...options, galaxy: 'a' as const } : options
  if (version >= 5) {
    return galaxyAt
  }
  const { planets: _planets, metals: _metals, ...rest } = galaxyAt as UniverseOptions & RemovedOptions
  return rest
}

interface RemovedOptions {
  planets?: unknown
  metals?: unknown
}

/* A save written with ?planets=forming, ?metals=planets or ?metals=off keyed itself on that option, so its stored key cannot be rebuilt from the options that remain. */
export function keyedOnRemovedOption(options: UniverseOptions): boolean {
  const { planets, metals } = options as UniverseOptions & RemovedOptions
  return planets === 'forming' || metals === 'planets' || metals === 'off'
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
  savedAt: number
  steps: number
  format: number
  fingerprint: string
  rules?: number
  summary: SaveSummary
}

export function entryOf(record: SaveRecord): SaveIndexEntry {
  const { key, seed, options, savedAt, steps, format, fingerprint, rules, summary } = record
  return { key, seed, options, savedAt, steps, format, fingerprint, rules, summary }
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
  away: AwayTally
  lastSeen: { steps: number; simTime: number; wallMs: number }
  view: { x: number; y: number; zoom: number; speed: number; selectedBody: number | null; following: boolean; planet?: { index: number; moon: number | null }; self?: true }
  chronicle?: GalaxyChronicleState
  heartTitles?: HeartTitlesState
  haloPairs?: HaloPairsState
  lateStory?: LateStoryState
  saved?: SavedRef[]
}

export interface SaveRecord extends SaveIndexEntry {
  snapshot: Snapshot
  host: HostSaveState
  page: PageState
}

/* Keyed by the rules version a save was written under: migrations[v] upgrades a record from v to v + 1. Saves without a rules field count as version 1. */
export const migrations: Record<number, (record: SaveRecord) => SaveRecord> = {
  1: (record) => ({ ...record, options: optionsAtRules(record.options, 1) }),
  2: (record) => ({ ...record, options: optionsAtRules(record.options, 2) }),
  3: (record) => record,
  4: (record) => {
    const options = optionsAtRules(record.options, 4)
    return { ...record, options, key: keyedOnRemovedOption(record.options) ? universeKey(record.seed, options) : record.key }
  },
}
