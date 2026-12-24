import type { GalaxyEvent } from '../galaxies/tracker'
import type { FeedRecord } from '../worker/feed'
import { isDisruption } from '../systems/pairDisplay'
import { say, type MessageKey } from './messages'
import type { FeedTier, PinKey, FeedWorld } from './feedTypes'

interface RecordRule {
  tier: FeedTier
  when(r: FeedRecord, w: FeedWorld): boolean
}

function tidalOf(r: FeedRecord): boolean | undefined {
  return typeof r.extra?.tidal === 'boolean' ? r.extra.tidal : undefined
}

export function tornRecord(r: FeedRecord, w: FeedWorld): boolean {
  return isDisruption(tidalOf(r), w.bodyAt(r.subjectId)?.mass)
}

export const HEART_PREFIX = 'Heart of '

const RECORD_RULES: readonly RecordRule[] = [
  { tier: 'notable', when: (r) => r.type === 'starDied' && (r.extra?.end === 'blackHole' || r.extra?.supernova === true) },
  { tier: 'notable', when: (r) => r.type === 'remnantCollapsed' },
  { tier: 'critical', when: (r, w) => r.type === 'planetStripped' && w.systemHabitable(r.subjectId) },
  { tier: 'notable', when: (r, w) => r.type === 'blackHoleCapture' && tornRecord(r, w) },
  { tier: 'critical', when: (r) => r.type === 'holesMerged' && r.extra?.central === true },
  { tier: 'notable', when: (r, w) => (r.type === 'haloEncounter' || r.type === 'halosMerged') && haloPairNamed(r, w) },
  { tier: 'notable', when: (r) => r.type === 'quasarWind' },
]

function haloPairNamed(r: FeedRecord, w: FeedWorld): boolean {
  return w.haloName(r.subjectId) !== undefined && w.haloName(r.otherId) !== undefined
}

export function haloPairText(key: 'haloEncounter' | 'haloMerged', r: FeedRecord, w: FeedWorld): string {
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

export const PIN_TIER: Partial<Record<PinKey, FeedTier>> = { habitableWorld: 'critical' }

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

export const LOGGED_BY_FEED: ReadonlySet<MessageKey> = new Set<MessageKey>([
  ...STORY_KEYS,
  'centralHolesMerge',
  'starCollision',
  'mergeBlackHole',
  'supernova',
  'whiteDwarf',
  'pulsar',
  'stellarBlackHole',
  'galaxyForms',
  'firstGalaxies',
  'galaxyMerging',
  'galaxyDispersed',
  'temperateHabitable',
  'nova',
  'typeIa',
  'remnantCollapsed',
  'tidalDisruption',
  'firstNova',
  'firstTidal',
  'firstBinary',
  'galaxyBecomes',
  'galaxyBursts',
  'coreAwakens',
  'savedEvent',
  'savedWorldLeft',
  'savedWorldBack',
  'savedWorldMinds',
  'savedWorldShieldHeld',
  'savedWorldLifeEnded',
  'firstLife',
  'firstMinds',
  'eraPeak',
  'eraWaning',
  'eraDim',
  'lastStar',
  'halfWorlds',
  'lastWorld',
  'firstDisc',
  'firstMerger',
  'firstQuasar',
  'firstKilonova',
  'firstStarfarers',
  'firstContact',
  'firstMegastructure',
  'galaxyUnited',
  'firstCivLost',
  'firstRare',
  'civAsk',
  'civChose',
  'civDecidedAlone',
  'civEnded',
])

export const TOAST_PIN: Partial<Record<MessageKey, PinKey>> = { redGiant: 'firstGiant', fateEndCrunch: 'endCrunch', fateEndRip: 'endRip', fateEndFreeze: 'endFreeze' }

export const TOAST_TIER: Partial<Record<MessageKey, FeedTier>> = { bang: 'notable', inflationEnd: 'notable', fateTurnaround: 'notable', fateRipGalaxies: 'notable', fateRipSystems: 'notable', fateEndCrunch: 'critical', fateEndRip: 'critical', fateEndFreeze: 'critical' }

export function tierOfRecord(r: FeedRecord, w: FeedWorld): FeedTier {
  for (const rule of RECORD_RULES) {
    if (rule.when(r, w)) {
      return rule.tier
    }
  }
  return 'routine'
}
