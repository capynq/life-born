import { LIMITS } from '../../src/config'
import { type CapState } from '../../src/features/blackHoleJets'
import { type EnvelopeLedger } from '../../src/features/stellarEvolution'
import { type StarLedger } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { type SurvivalRecord } from '../survivalProbe'
import { type SystemsSample, type LedgerRecord, type GroupSample } from './worldGroups'
import { type HaloSample } from './pairs'
import { type Dynamics } from './records'

export const SNAP_SECONDS = 30
export const CHECK_SECONDS = 60
export const HALO_MIN_MEMBERS = 20
export const HALO_LINKING = 0.2
export const YOUNG_AGE = 10
export const NEAR_HOLE = 20

export const TARGET = {
  firstStarMin: 10,
  firstStarMax: 90,
  stars300: 40,
  stars600: 100,
  galaxy600: 30,
  inHalos: 0.5,
  bodies: LIMITS.maxBodies,
  collisionsMin: 10,
  collisionsMax: 60,
  capMax: 480,
  haloShare: 0.25,
  haloCountMin: 3,
  haloCountMax: 8,
} as const

export interface Clump {
  cx: number
  cy: number
  mass: number
  count: number
  radius90: number
  rt: number | null
}

export interface Snapshot {
  halos: Clump[]
  bound: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  stellar: number
  dust: number
  cap: number
  bodies: number
  largestGalaxy: number
  starsInHalos: number
  largestStellar: number
  stellarInHalos: number
  dmTotal: number
  gasInHalos: number
  dmInHalos: number
  masses: KindMass
  holes: HoleStats
}

export interface KindMass {
  dust: number
  star: number
  bh: number
  compact: number
  dm: number
}

export const STELLAR_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar]

export interface HoleStats {
  count: number
  mass: number
  largest: number
  atLargestHalo: boolean | null
}

export interface Birth {
  t: number
  x: number
  y: number
}

export interface Collision extends Birth {
  remnantKind: number
  mass: number
  youngAge: number
  oldAge: number
  speedRatio: number
  holeDistance: number
}

export interface SeedResult {
  seed: number
  firstStar: number
  capMax: number
  deaths: { t: number; mass: number }[]
  births: number
  inBirths: number
  collisions: number
  inCollisions: number
  remnants: Map<string, number>
  log: Collision[]
  snapshots: Map<number, Snapshot>
  end: Snapshot
  endStarMasses: number[]
  stepMs: number
  maxBlockMs: number
  dynamics: Dynamics
  haloDensity: number
  ledger: StarLedger
  windowStepMs: number
  windowSteps: number
  records: LedgerRecord[]
  survival: SurvivalRecord
  systems600: SystemsSample
  systemsEnd: SystemsSample
  world: WorldMetrics
  groupSamples: Map<number, GroupSample>
  haloSamples: Map<number, HaloSample>
  pairTime: number
  capSplit: CapState | undefined
  envelope: EnvelopeLedger
}

export interface WorldMetrics {
  galaxies: number
  voidFraction: number
  galaxyPairMedian: number
  starGalaxyMedian: number
  starGalaxyP5: number
}
