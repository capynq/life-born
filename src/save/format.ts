import type { Snapshot } from '../engine/snapshot'
import type { Fate } from '../features/fate'
import type { NameBookState } from '../names/book'
import { hash32 } from '../sim/rng'
import type { GalaxyTrackerState } from '../galaxies/tracker'
import type { FeedLogState } from '../ui/feedPolicy'
import type { MilestonesState } from '../ui/milestones'
import type { RogueCausesState } from '../ui/rogueCauses'
import type { ToastPolicyState } from '../ui/toastPolicy'
import type { FeedRecord } from '../worker/feed'
import type { HostSaveState } from '../worker/protocol'
import type { AwayTally } from './away'

export const SAVE_FORMAT = 1

export const DEFAULT_GOLDEN = 'c87498457357b741'
export const HALOS_OFF_GOLDEN = 'ce3fdfd8fccc515c'
export const SIM_FINGERPRINT = `${DEFAULT_GOLDEN}.${HALOS_OFF_GOLDEN}`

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
  cosmos?: boolean
  fate?: Fate
}

export const UNIVERSE_OPTION_KEYS: readonly (keyof UniverseOptions)[] = [
  'binaries',
  'bhRule',
  'cosmos',
  'envelopeEscapes',
  'fate',
  'halos',
  'keepBirthMass',
  'quasar',
  'scale',
  'smbh',
  'spin',
  'voidContrast',
]

const OMITTED_WHEN: Partial<Pick<UniverseOptions, 'quasar' | 'cosmos' | 'fate'>> = { quasar: false, cosmos: false, fate: 'lambda' }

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
    if (key in OMITTED_WHEN && options[key] === OMITTED_WHEN[key as keyof typeof OMITTED_WHEN]) {
      continue
    }
    if (key === 'fate' && options.cosmos !== true) {
      continue
    }
    canonical[key] = options[key]
  }
  return `${seed}.${hashText(JSON.stringify(canonical)).toString(16).padStart(8, '0')}`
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
  summary: SaveSummary
}

export function entryOf(record: SaveRecord): SaveIndexEntry {
  const { key, seed, options, savedAt, steps, format, fingerprint, summary } = record
  return { key, seed, options, savedAt, steps, format, fingerprint, summary }
}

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
  view: { x: number; y: number; zoom: number; speed: number; selectedBody: number | null; following: boolean }
}

export interface SaveRecord extends SaveIndexEntry {
  snapshot: Snapshot
  host: HostSaveState
  page: PageState
}

export const migrations: Record<number, (old: unknown) => unknown> = {}
