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

export const DEFAULT_GOLDEN = '056cb8eeaef466da'
export const SIM_FINGERPRINT = DEFAULT_GOLDEN
export const RULES_VERSION = 21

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

/* These six options were switches once and are gone. The key of every universe saved while they existed digests them at their default values, so they stay in the digest frozen at those values, in the alphabetical order it listed them in, and a saved universe is found under the key it was saved with. */
const FROZEN_DEFAULTS = { binaries: true, bhRule: 'vent', envelopeEscapes: true, halos: false, keepBirthMass: true, smbh: true } as const

export function universeKey(seed: number, options: UniverseOptions): string {
  const canonical: Record<string, unknown> = {
    bhRule: FROZEN_DEFAULTS.bhRule,
    binaries: FROZEN_DEFAULTS.binaries,
    envelopeEscapes: FROZEN_DEFAULTS.envelopeEscapes,
    halos: FROZEN_DEFAULTS.halos,
    keepBirthMass: FROZEN_DEFAULTS.keepBirthMass,
    scale: options.scale,
    smbh: FROZEN_DEFAULTS.smbh,
    spin: options.spin,
    voidContrast: options.voidContrast,
  }
  if (options.fate !== 'lambda') {
    canonical.fate = options.fate
  }
  return `${seed}.c${hashText(JSON.stringify(canonical)).toString(16).padStart(8, '0')}`
}

/* Every key since the expanding box became the default is `<seed>.c<8 hex>`. The keys of the legacy, non-expanding universe have no `c`. */
export function isLegacyKey(key: string): boolean {
  return !/^\d+\.c[0-9a-f]{8}$/.test(key)
}

interface RemovedOptions {
  planets?: unknown
  metals?: unknown
  binaries?: boolean
  halos?: boolean
  smbh?: boolean
  quasar?: boolean
  bhRule?: string
  galaxy?: string
  cosmos?: boolean
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
}

const REMOVED_OPTION_KEYS: readonly (keyof RemovedOptions)[] = ['planets', 'metals', 'binaries', 'halos', 'smbh', 'quasar', 'bhRule', 'galaxy', 'cosmos', 'keepBirthMass', 'envelopeEscapes']

/* The options of a save under today's rules. Saves from before the switches went may carry planets, metals, binaries, halos, smbh, quasar, bhRule, galaxy, cosmos, keepBirthMass and envelopeEscapes: the universe now always runs the expanding box, galaxy A, binaries, the vent rule, kept birth mass and envelope escapes, so the fields are dropped. */
export function withoutRemovedOptions(options: UniverseOptions): UniverseOptions {
  const kept: Record<string, unknown> = { ...options }
  for (const key of REMOVED_OPTION_KEYS) {
    delete kept[key]
  }
  return kept as unknown as UniverseOptions
}

/* A save written with one of the removed switches off its default keyed itself on that option, so its stored key cannot be rebuilt from the options that remain. */
export function keyedOnRemovedOption(options: UniverseOptions): boolean {
  const { planets, metals, binaries, halos, smbh, quasar, bhRule, galaxy, keepBirthMass, envelopeEscapes } = options as UniverseOptions & RemovedOptions
  return planets === 'forming' || metals === 'planets' || metals === 'off' || binaries === false || halos === true || smbh === false || quasar === true || bhRule === 'decline' || galaxy === 'classic' || keepBirthMass === false || envelopeEscapes === false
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
  outsideZone?: string[]
  /* LB-8's sparks: the keys earned on the page (app/handEarn.ts), absent while none is. A save without it (written before the hand) is seeded once from its Story, saved worlds and saved civs when it resumes, so no migration and no RULES_VERSION bump: the sim's state is untouched. */
  /* `pending` (LB-127): the cost of a hand command still in the sim's queue when the save was written, present only then, so the budget does not show the full amount after a reload until it lands. */
  hand?: { earned: string[]; pending?: { seq: number; cost: number; key: string; target: string } }
}

export interface SaveRecord extends SaveIndexEntry {
  snapshot: Snapshot
  host: HostSaveState
  page: PageState
}

function dropRemovedOptions(record: SaveRecord): SaveRecord {
  const options = withoutRemovedOptions(record.options)
  return { ...record, options, key: keyedOnRemovedOption(record.options) ? universeKey(record.seed, options) : record.key }
}

const REMOVED_FEATURE_STATE = ['starGrowth', 'envelopeEscapes']

function dropRemovedSwitchState(record: SaveRecord): SaveRecord {
  const dropped = dropRemovedOptions(record)
  const featureState: Record<string, unknown> = { ...dropped.snapshot.featureState }
  for (const key of REMOVED_FEATURE_STATE) {
    delete featureState[key]
  }
  return { ...dropped, snapshot: { ...dropped.snapshot, featureState } }
}

/* Keyed by the rules version a save was written under: migrations[v] upgrades a record from v to v + 1. Saves without a rules field count as version 1. */
export const migrations: Record<number, (record: SaveRecord) => SaveRecord> = {
  1: (record) => record,
  2: (record) => record,
  3: (record) => record,
  4: dropRemovedOptions,
  5: dropRemovedOptions,
  6: (record) => record,
  7: dropRemovedSwitchState,
  8: (record) => record,
  9: (record) => record,
  10: (record) => record,
  11: (record) => record,
  12: (record) => record,
  13: (record) => record,
  14: (record) => record,
  15: (record) => record,
  16: (record) => record,
  17: (record) => record,
  18: (record) => record,
  19: (record) => record,
  20: (record) => record,
}
