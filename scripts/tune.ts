import { ACCRETION, BINARY, BLACK_HOLE, COOLING, COSMIC, DUST_CAP, EXPANSION, FEEDBACK, GAME_SIM, GRAVITY, HALOS, INFLOW, LIMITS, PLANET_SYSTEMS, PRESSURE, SMBH, STAR_FORMATION, STAR_GROWTH, STELLAR, STRIP, WORLD } from '../src/config'
import type { Region } from '../src/engine/region'
import { dustCap, dustCount } from '../src/features/dustCap'
import { scaledCosmic } from '../src/features/world'
import { capActive, capState, fedOf, type CapState, type EaterClass, type Source } from '../src/features/blackHoleJets'
import { enclosedFraction, HALOS_FEATURE_ID, haloRecords, type HaloRecord } from '../src/features/halos/model'
import { BINARY_COMPONENT, type PairRecord } from '../src/features/binaries'
import { envelopeLedgerOf, type EnvelopeLedger } from '../src/features/stellarEvolution'
import { lostCause } from '../src/systems/lost'
import { planetLedger, planetRetention, recordOf, stripReach, type PlanetCounts } from '../src/features/planetSystems'
import { binaryCounters, cloneLedger, type StarLedger } from '../src/features/starLedger'
import { Kind } from '../src/sim/bodies'
import { friendsOfFriends, halos, spacingOf, type Halo } from '../src/sim/fof'
import { MERGE_MIN_MEMBERS } from '../src/galaxies/tracker'
import { applyMatterEnv } from './matterEnv'
import { bodyStateHash } from '../src/sim/stateHash'
import { createGameRegion } from '../src/worker/simHost'
import { keepsPlanet, stableRange, systemLight, type PairStageLabel } from '../src/systems/binary'
import { planetStateFromLight } from '../src/systems/classify'
import { starLight } from '../src/systems/star'
import { systemOfStar } from '../src/systems/seed'
import { halfMassRadius, spinOf } from './discSpin'
import { PassProbe, starsAt, survivalOf, type StarSample, type SurvivalRecord } from './survivalProbe'

const env = process.env

function parseSeeds(raw: string | undefined): number[] {
  if (raw === undefined) {
    return [1, 2, 3]
  }
  return raw.split(',').flatMap((part) => {
    const range = /^\s*(\d+)\s*\.\.\s*(\d+)\s*$/.exec(part)
    if (range !== null) {
      const lo = Number(range[1])
      const hi = Number(range[2])
      return Array.from({ length: hi - lo + 1 }, (_, k) => lo + k)
    }
    return [Number(part.trim())]
  })
}

const SEEDS = parseSeeds(env.SEEDS)
const SIM_SECONDS = env.DURATION !== undefined ? Number(env.DURATION) : 600
const DISABLE = env.DISABLE !== undefined ? env.DISABLE.split(',').map((s) => s.trim()).filter((s) => s.length > 0) : []

function numberEnv(name: string): number | undefined {
  const raw = env[name]
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${raw}`)
  }
  return value
}

function override(name: string, target: object, key: string): void {
  const value = numberEnv(name)
  if (value !== undefined) {
    Object.assign(target, { [key]: value })
  }
}

if (env.BLOCK === '1') {
  Object.assign(GRAVITY, { blockSteps: true })
}
override('ETA', GRAVITY, 'eta')
override('MAXR', GRAVITY, 'maxRung')
override('SPEED_ETA', GRAVITY, 'speedEta')
override('STAR_HIT', ACCRETION, 'starHitScale')
override('STAR_STICK', ACCRETION, 'starStick')
override('PROTOSTAR_AGE', STAR_GROWTH, 'protostarAge')
override('ROCKY_SHARE', STAR_GROWTH, 'rockyShare')
if (env.BINARIES === '1' || env.BINARIES === '0') {
  Object.assign(BINARY, { enabled: env.BINARIES === '1' })
}
if (env.KEEP_BIRTH === '1' || env.KEEP_BIRTH === '0') {
  Object.assign(STAR_GROWTH, { keepBirthMass: env.KEEP_BIRTH === '1' })
}
if (env.COMPACT_ACCRETES === '0') {
  Object.assign(STAR_GROWTH, { compactAccretes: false })
}
override('OLD_HIT', ACCRETION, 'oldHitFactor')
override('SETTLE_START', ACCRETION, 'settleStart')
override('SETTLE_END', ACCRETION, 'settleEnd')
override('INFLOW_RATE', INFLOW, 'baseRate')
override('MIN_WAVELENGTH', COSMIC, 'minWavelength')
override('MAX_WAVELENGTH', COSMIC, 'maxWavelength')
override('SPECTRAL_INDEX', COSMIC, 'spectralIndex')
override('DISPLACEMENT_RMS', COSMIC, 'displacementRms')
override('HUBBLE_FRACTION', COSMIC, 'hubbleFraction')
override('EXPANSION_LAMBDA', EXPANSION, 'lambda')
override('CAP_GROWTH', DUST_CAP, 'growth')
override('SF_MIN_DARK', STAR_FORMATION, 'minDarkMass')
override('DARK_RADIUS', STAR_FORMATION, 'darkRadius')
override('COOL_MIN_DARK', COOLING, 'minDarkMass')
override('COOL_HZ', COOLING, 'rateHz')
override('THETA', GAME_SIM, 'theta')
override('INFLOW_TARGETS', INFLOW, 'targets')
override('HALO_DISTANCE', INFLOW, 'haloDistance')
override('BOUND_FACTOR', INFLOW, 'boundFactor')
override('SPIN_FACTOR', INFLOW, 'spinFactor')
override('EJECTA_FLOOR', DUST_CAP, 'ejectaSpeed')
override('EJECTA_ESCAPE', DUST_CAP, 'ejectaEscapeFactor')
override('BH_STICK', BLACK_HOLE, 'absorbStick')
override('BH_HIT', BLACK_HOLE, 'radiusScale')
override('BH_FORM', BLACK_HOLE, 'formationMass')
override('BH_RETAIN', BLACK_HOLE, 'retain')
override('BH_JET_SPEED', BLACK_HOLE, 'jetSpeedFactor')
override('BH_JET_SPREAD', BLACK_HOLE, 'jetSpread')
override('BH_JET_PRECESS', BLACK_HOLE, 'jetPrecess')
override('HALO_DRAG', COOLING, 'haloDrag')
override('HALO_DRAG_MIN_DARK', COOLING, 'haloDragMinDark')
override('GAS_COUNT', COSMIC, 'gasCount')
override('COOL_CELL', COOLING, 'cell')
override('COOL_GRID_RATE', COOLING, 'gridRate')
override('FB_RADIUS', FEEDBACK, 'radius')
override('FB_AGE', FEEDBACK, 'age')
override('SF_GRID_DENSITY', STAR_FORMATION, 'gridDensity')
override('SF_EFFICIENCY', STAR_FORMATION, 'efficiency')
override('SF_MAX_STAR', STAR_FORMATION, 'maxStarMass')
override('SF_GATHER', STAR_FORMATION, 'gatherRadius')
override('SF_MAX_DISP', STAR_FORMATION, 'maxDispersion')
override('SF_TIMESCALE', STAR_FORMATION, 'timescale')
override('SF_JEANS', STAR_FORMATION, 'jeansFactor')
override('P_CS', PRESSURE, 'soundSpeed')
override('P_CELL', PRESSURE, 'cell')
override('P_HII_CS', PRESSURE, 'hiiSoundSpeed')
override('P_HII_R', PRESSURE, 'hiiRadius')
override('P_HII_AGE', PRESSURE, 'hiiMaxAge')
override('ST_TAU', STELLAR, 'tauRef')
override('ST_EXP', STELLAR, 'exponent')
override('ST_WD_MAX', STELLAR, 'wdMax')
override('ST_NS_MAX', STELLAR, 'nsMax')
override('ST_BH_FRAC', STELLAR, 'bhFraction')
override('ENVELOPE_FACTOR', STELLAR, 'envelopeEscapeFactor')
if (env.ENVELOPE_ESCAPES === '1' || env.ENVELOPE_ESCAPES === '0') {
  Object.assign(STELLAR, { envelopeEscapes: env.ENVELOPE_ESCAPES === '1' })
}
override('STRIP_K', STRIP, 'k')
override('STRIP_SCALE', STRIP, 'scale')
override('WORLD_SCALE', WORLD, 'scale')
override('VOID_CONTRAST', WORLD, 'voidContrast')
if (env.HALOS === '1') {
  Object.assign(HALOS, { enabled: true })
}
if (env.SMBH === '1' || env.SMBH === '0') {
  Object.assign(SMBH, { enabled: env.SMBH === '1' })
}
if (env.SMBH_RULE !== undefined) {
  if (env.SMBH_RULE !== 'vent' && env.SMBH_RULE !== 'decline') {
    throw new Error(`SMBH_RULE must be vent or decline, got ${env.SMBH_RULE}`)
  }
  Object.assign(SMBH, { fullRule: env.SMBH_RULE })
}
if (env.PLANET_SYSTEMS === '1') {
  Object.assign(PLANET_SYSTEMS, { enabled: true })
}
if (env.STELLAR === '0') {
  Object.assign(STELLAR, { enabled: false })
}
const RES = numberEnv('RES') ?? 1
if (!Number.isInteger(RES) || RES < 1) {
  throw new Error(`RES must be a positive integer, got ${RES}`)
}
Object.assign(COSMIC, {
  dmCount: COSMIC.dmCount * RES,
  dmMass: COSMIC.dmMass / RES,
  gasCount: COSMIC.gasCount * RES,
  gasMass: COSMIC.gasMass / RES,
})
Object.assign(LIMITS, { maxDust: LIMITS.maxDust * RES, maxBodies: LIMITS.maxBodies * RES })
Object.assign(DUST_CAP, {
  ejectaMinMass: DUST_CAP.ejectaMinMass / RES,
  ejectaMaxMass: DUST_CAP.ejectaMaxMass / RES,
})
Object.assign(INFLOW, { baseRate: INFLOW.baseRate * RES })
applyMatterEnv()
const TIME_FROM = numberEnv('TIME_FROM')
if (env.COOL_MODE !== undefined) {
  if (env.COOL_MODE !== 'pairs' && env.COOL_MODE !== 'grid') {
    throw new Error(`COOL_MODE must be pairs or grid, got ${env.COOL_MODE}`)
  }
  Object.assign(COOLING, { mode: env.COOL_MODE })
}
if (env.SF_MODE !== undefined) {
  if (env.SF_MODE !== 'pairs' && env.SF_MODE !== 'grid' && env.SF_MODE !== 'jeans') {
    throw new Error(`SF_MODE must be pairs, grid or jeans, got ${env.SF_MODE}`)
  }
  Object.assign(STAR_FORMATION, { mode: env.SF_MODE })
}
if (env.DUST_DUST !== undefined) {
  if (env.DUST_DUST !== 'merge' && env.DUST_DUST !== 'none') {
    throw new Error(`DUST_DUST must be merge or none, got ${env.DUST_DUST}`)
  }
  Object.assign(ACCRETION, { dustDust: env.DUST_DUST })
}
if (env.INFLOW_MODE !== undefined) {
  if (env.INFLOW_MODE !== 'origin' && env.INFLOW_MODE !== 'halos') {
    throw new Error(`INFLOW_MODE must be origin or halos, got ${env.INFLOW_MODE}`)
  }
  Object.assign(INFLOW, { mode: env.INFLOW_MODE })
}
if (env.INFLOW_SPEED_MODE !== undefined) {
  if (env.INFLOW_SPEED_MODE !== 'fixed' && env.INFLOW_SPEED_MODE !== 'bound') {
    throw new Error(`INFLOW_SPEED_MODE must be fixed or bound, got ${env.INFLOW_SPEED_MODE}`)
  }
  Object.assign(INFLOW, { speedMode: env.INFLOW_SPEED_MODE })
}
if (env.HALO_DRAG_MODE !== undefined) {
  if (env.HALO_DRAG_MODE !== 'full' && env.HALO_DRAG_MODE !== 'radial') {
    throw new Error(`HALO_DRAG_MODE must be full or radial, got ${env.HALO_DRAG_MODE}`)
  }
  Object.assign(COOLING, { haloDragMode: env.HALO_DRAG_MODE })
}

const SNAP_SECONDS = 30
const CHECK_SECONDS = 60
const HALO_MIN_MEMBERS = 20
const HALO_LINKING = 0.2
const YOUNG_AGE = 10
const NEAR_HOLE = 20

const TARGET = {
  firstStarMin: 10,
  firstStarMax: 90,
  stars300: 40,
  stars600: 100,
  galaxy600: 30,
  inHalos: 0.5,
  bodies: 5000,
  collisionsMin: 10,
  collisionsMax: 60,
  capMax: 480,
  haloShare: 0.25,
  haloCountMin: 3,
  haloCountMax: 8,
} as const

interface Clump {
  cx: number
  cy: number
  mass: number
  count: number
  radius90: number
  rt: number | null
}

interface Snapshot {
  halos: Clump[]
  bound: number
  vented: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  stellar: number
  dust: number
  cap: number
  inflowMass: number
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

interface KindMass {
  dust: number
  star: number
  bh: number
  compact: number
  dm: number
}

const STELLAR_KINDS: readonly number[] = [Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar]

interface HoleStats {
  count: number
  mass: number
  largest: number
  atLargestHalo: boolean | null
}

interface Birth {
  t: number
  x: number
  y: number
}

interface Collision extends Birth {
  remnantKind: number
  mass: number
  youngAge: number
  oldAge: number
  speedRatio: number
  holeDistance: number
}

interface SeedResult {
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

interface WorldMetrics {
  galaxies: number
  voidFraction: number
  galaxyPairMedian: number
  starGalaxyMedian: number
  starGalaxyP5: number
}

const VOID_GRID = 24
const VOID_BORDER = 1

function worldMetrics(region: Region, found: Clump[]): WorldMetrics {
  const { bodies } = region
  const stellar: number[] = []
  const stars: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (STELLAR_KINDS.includes(bodies.kind[i])) {
      stellar.push(i)
    }
    if (bodies.kind[i] === Kind.Star) {
      stars.push(i)
    }
  }
  const xs = stellar.map((i) => bodies.x[i])
  const ys = stellar.map((i) => bodies.y[i])
  const x0 = quantile(xs, 0.05)
  const x1 = quantile(xs, 0.95)
  const y0 = quantile(ys, 0.05)
  const y1 = quantile(ys, 0.95)
  const occupied = new Uint8Array(VOID_GRID * VOID_GRID)
  for (const i of stellar) {
    const cx = Math.min(VOID_GRID - 1, Math.max(0, Math.floor(((bodies.x[i] - x0) / (x1 - x0 || 1)) * VOID_GRID)))
    const cy = Math.min(VOID_GRID - 1, Math.max(0, Math.floor(((bodies.y[i] - y0) / (y1 - y0 || 1)) * VOID_GRID)))
    occupied[cy * VOID_GRID + cx] = 1
  }
  let interior = 0
  let empty = 0
  for (let cy = VOID_BORDER; cy < VOID_GRID - VOID_BORDER; cy++) {
    for (let cx = VOID_BORDER; cx < VOID_GRID - VOID_BORDER; cx++) {
      interior++
      if (occupied[cy * VOID_GRID + cx] === 0) {
        empty++
      }
    }
  }
  const pairs: number[] = []
  for (let a = 0; a < found.length; a++) {
    for (let b = a + 1; b < found.length; b++) {
      pairs.push(Math.hypot(found[a].cx - found[b].cx, found[a].cy - found[b].cy))
    }
  }
  const nearest = stars.map((i) => {
    let best = Infinity
    for (const h of found) {
      best = Math.min(best, Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy))
    }
    return best
  })
  return {
    galaxies: found.length,
    voidFraction: interior === 0 ? NaN : empty / interior,
    galaxyPairMedian: median(pairs),
    starGalaxyMedian: median(nearest),
    starGalaxyP5: quantile(nearest, 0.05),
  }
}

interface SystemsSample {
  retention: { stars: number; median: number }
  ledger: PlanetCounts | null
}

const RETENTION_AGE = 300

function systemsSample(region: Region): SystemsSample {
  return { retention: planetRetention(region, RETENTION_AGE), ledger: planetLedger(region) }
}

interface Quantiles {
  n: number
  p10: number
  p50: number
  p90: number
  max: number
}

interface LedgerRecord {
  t: number
  starBorn: number
  living: number[]
  holeMass: number
  holes: number
  initialHoleMass: number
  vented: number
  ledger: StarLedger
}

const GROUP_SAMPLES: readonly number[] = [300, 600, 1200, 1800, 2400]
const RETAIN_FROM = 1800
const RETAIN_TO = 2400
/* Frozen for every run and sample so on and off compare: median of the page rule (0.2 x star spacing) at 600-2400 s, seeds 1-2. */
const STAR_LINKING = 89.5

interface GroupSample {
  groups: number[][]
  stars: Set<number>
  grains: number
  positions: Map<number, [number, number]>
}

function starGroupSample(region: Region): GroupSample {
  const { bodies } = region
  const rows: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Star) {
      rows.push(i)
    }
  }
  const xs = Float64Array.from(rows, (i) => bodies.x[i])
  const ys = Float64Array.from(rows, (i) => bodies.y[i])
  const ids = Float64Array.from(rows, (i) => bodies.id[i])
  const { groups } = friendsOfFriends(xs, ys, ids, STAR_LINKING)
  return {
    groups: groups.filter((g) => g.length >= MERGE_MIN_MEMBERS).map((g) => g.map((k) => ids[k])),
    stars: new Set(ids),
    grains: countKind(region, Kind.DarkMatter),
    positions: new Map(rows.map((i): [number, [number, number]] => [bodies.id[i], [bodies.x[i], bodies.y[i]]])),
  }
}

function largestGroupOf(sample: GroupSample): number[] {
  return sample.groups.reduce<number[]>((best, g) => (g.length > best.length ? g : best), [])
}

function boundRetention(samples: Map<number, GroupSample>): { share: number; gone: number } {
  const before = samples.get(RETAIN_FROM)
  const after = samples.get(RETAIN_TO)
  const members = before === undefined ? [] : largestGroupOf(before)
  if (after === undefined || members.length === 0) {
    return { share: NaN, gone: NaN }
  }
  const grouped = new Set(after.groups.flat())
  return {
    share: members.filter((id) => grouped.has(id)).length / members.length,
    gone: members.filter((id) => !after.stars.has(id)).length,
  }
}

function cohortOf(samples: Map<number, GroupSample>): { alive: number; near: number } {
  const before = samples.get(RETAIN_FROM)
  const after = samples.get(RETAIN_TO)
  const members = before === undefined ? [] : largestGroupOf(before)
  if (after === undefined || members.length === 0) {
    return { alive: NaN, near: NaN }
  }
  const survivors = members.filter((id) => after.stars.has(id))
  const surviving = new Set(survivors)
  let home: number[] = []
  let homeCount = -1
  for (const group of after.groups) {
    const count = group.filter((id) => surviving.has(id)).length
    if (count > homeCount) {
      home = group
      homeCount = count
    }
  }
  const homePoints = home.map((id) => after.positions.get(id)).filter((p): p is [number, number] => p !== undefined)
  if (homePoints.length === 0) {
    return { alive: survivors.length / members.length, near: 0 }
  }
  const cx = homePoints.reduce((sum, p) => sum + p[0], 0) / homePoints.length
  const cy = homePoints.reduce((sum, p) => sum + p[1], 0) / homePoints.length
  const r90 = quantile(homePoints.map((p) => Math.hypot(p[0] - cx, p[1] - cy)), 0.9)
  const near = survivors.filter((id) => {
    const p = after.positions.get(id)
    return p !== undefined && Math.hypot(p[0] - cx, p[1] - cy) <= 2 * r90
  })
  return { alive: survivors.length / members.length, near: near.length / members.length }
}

function groupMetrics(samples: Map<number, GroupSample>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [t, sample] of samples) {
    out[`star-groups@${t}`] = sample.groups.length
    out[`largest-group@${t}`] = largestGroupOf(sample).length
    out[`stars-in-groups@${t}`] = sample.groups.reduce((sum, g) => sum + g.length, 0)
    out[`grains@${t}`] = sample.grains
  }
  const retention = boundRetention(samples)
  out['bound-retention'] = retention.share
  out['bound-gone'] = retention.gone
  return out
}

interface HaloSample {
  count: number
  mass: number
  condensed: number
  offset: number
  centralTotal: number
  momentum: number
  starsEaten: number
  vented: number
  jetDust: number
  probe: CentralProbe | undefined
  centralFlagged: number
  censusFed: number
  censusTotal: number
}

interface CentralShare {
  flagged: number
  fed: number
  total: number
}

interface CentralProbe {
  hole: number
  holeMass: number
  distance: number
  radius: number
  stellar: number
  target: number
  host: number
  central: boolean
  records: number
}

interface PairRun {
  start: number
  last: number
}

interface PairTracker {
  open: Map<string, PairRun>
  longest: number
}

function initialDarkMass(): number {
  const cosmic = scaledCosmic()
  return cosmic.dmCount * cosmic.dmMass
}

interface Momentum {
  px: number
  py: number
  speed: number
}

function momentumOf(region: Region): Momentum {
  const { bodies } = region
  let px = 0
  let py = 0
  let speed = 0
  for (let i = 0; i < bodies.count; i++) {
    px += bodies.mass[i] * bodies.vx[i]
    py += bodies.mass[i] * bodies.vy[i]
    speed += bodies.mass[i] * Math.hypot(bodies.vx[i], bodies.vy[i])
  }
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a >= 0) {
      px += rec.M * bodies.vx[a]
      py += rec.M * bodies.vy[a]
      speed += rec.M * Math.hypot(bodies.vx[a], bodies.vy[a])
    }
  }
  return { px, py, speed }
}

function heaviestHoleWithin(region: Region, x: number, y: number, radius: number): { id: number; mass: number; distance: number } | undefined {
  const { bodies } = region
  let best: { id: number; mass: number; distance: number } | undefined
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    const distance = Math.hypot(bodies.x[i] - x, bodies.y[i] - y)
    if (distance > radius) {
      continue
    }
    const mass = bodies.mass[i]
    const id = bodies.id[i]
    if (best === undefined || mass > best.mass || (mass === best.mass && id < best.id)) {
      best = { id, mass, distance }
    }
  }
  return best
}

function stellarWithin(region: Region, x: number, y: number, radius: number): number {
  const { bodies } = region
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    if (STELLAR_KINDS.includes(bodies.kind[i]) && Math.hypot(bodies.x[i] - x, bodies.y[i] - y) <= radius) {
      total += bodies.mass[i]
    }
  }
  return total
}

function centralShareOf(region: Region): CentralShare {
  if (!capActive(region)) {
    return { flagged: NaN, fed: NaN, total: NaN }
  }
  const state = capState(region)
  const { bodies } = region
  let best = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && state.central[bodies.id[i]] === true && (best < 0 || bodies.mass[i] > bodies.mass[best])) {
      best = i
    }
  }
  const last = state.centralLog[state.centralLog.length - 1]
  const flagged = last === undefined ? NaN : last[1]
  if (best < 0) {
    return { flagged, fed: NaN, total: NaN }
  }
  const host = state.hosts[bodies.id[best]]
  return { flagged, fed: fedOf(region, bodies.id[best]) / host, total: bodies.mass[best] / host }
}

function haloSampleOf(region: Region, p0: Momentum): HaloSample {
  const clumps = haloCatalog(region)
  const share = centralShareOf(region)
  const ledger = cloneLedger(region)
  const now = momentumOf(region)
  const offsets: number[] = []
  let central = NaN
  let bestStellar = -1
  let probe: CentralProbe | undefined
  for (const c of clumps) {
    const radius = c.rt ?? c.radius90
    const hole = heaviestHoleWithin(region, c.cx, c.cy, radius)
    const stellar = stellarWithin(region, c.cx, c.cy, radius)
    if (hole !== undefined && c.rt !== null) {
      offsets.push(hole.distance / (c.rt / HALOS.concentration))
    }
    if (stellar > bestStellar) {
      bestStellar = stellar
      central = hole === undefined || stellar === 0 ? NaN : hole.mass / stellar
      probe = hole === undefined ? undefined : centralProbeOf(region, hole, radius, stellar)
    }
  }
  return {
    count: clumps.length,
    mass: clumps.reduce((sum, c) => sum + c.mass, 0),
    condensed: boundMassOf(region) / initialDarkMass(),
    offset: median(offsets),
    centralTotal: central,
    momentum: now.speed > 0 ? Math.hypot(now.px - p0.px, now.py - p0.py) / now.speed : NaN,
    starsEaten: ledger.blackHoleAbsorbed,
    vented: ventedOf(region),
    jetDust: ledger.holeOutflowMass,
    probe,
    centralFlagged: share.flagged,
    censusFed: share.fed,
    censusTotal: share.total,
  }
}

function centralProbeOf(region: Region, hole: { id: number; mass: number; distance: number }, radius: number, stellar: number): CentralProbe {
  const state = capActive(region) ? capState(region) : undefined
  return {
    hole: hole.id,
    holeMass: hole.mass,
    distance: hole.distance,
    radius,
    stellar,
    target: state?.targets[hole.id] ?? NaN,
    host: state?.hosts[hole.id] ?? NaN,
    central: state?.central[hole.id] === true,
    records: haloRecords(region).length,
  }
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function scaleAt(region: Region, x: number, y: number): number | undefined {
  const { bodies } = region
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a >= 0 && Math.hypot(x - bodies.x[a], y - bodies.y[a]) < rec.r_t) {
      return rec.r_t / HALOS.concentration
    }
  }
  return undefined
}

function closeRun(region: Region, tracker: PairTracker, key: string, run: PairRun): void {
  const { bodies } = region
  const alive = key.split(':').every((part) => {
    const i = bodies.indexOf(Number(part))
    return i >= 0 && bodies.kind[i] === Kind.BlackHole
  })
  if (alive) {
    tracker.longest = Math.max(tracker.longest, run.last - run.start)
  }
  tracker.open.delete(key)
}

function trackPairs(region: Region, tracker: PairTracker): void {
  const { bodies } = region
  const holes: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && bodies.mass[i] > SMBH.frictionMass) {
      holes.push(i)
    }
  }
  const inRange = new Set<string>()
  for (let a = 0; a < holes.length; a++) {
    for (let b = a + 1; b < holes.length; b++) {
      const i = holes[a]
      const j = holes[b]
      const rs = scaleAt(region, (bodies.x[i] + bodies.x[j]) / 2, (bodies.y[i] + bodies.y[j]) / 2)
      if (rs === undefined || Math.hypot(bodies.x[i] - bodies.x[j], bodies.y[i] - bodies.y[j]) >= 2 * rs) {
        continue
      }
      const key = pairKey(bodies.id[i], bodies.id[j])
      inRange.add(key)
      const run = tracker.open.get(key)
      if (run === undefined) {
        tracker.open.set(key, { start: region.time, last: region.time })
      } else {
        run.last = region.time
      }
    }
  }
  for (const [key, run] of tracker.open) {
    if (!inRange.has(key)) {
      closeRun(region, tracker, key, run)
    }
  }
}

function finishPairs(region: Region, tracker: PairTracker): void {
  for (const [key, run] of tracker.open) {
    closeRun(region, tracker, key, run)
  }
}

function haloMetrics(samples: Map<number, HaloSample>, pairTime: number): Record<string, number> {
  const out: Record<string, number> = { 'hole-pair-time': pairTime, 'field-ms': NaN }
  for (const [t, s] of samples) {
    out[`halo-count@${t}`] = s.count
    out[`halo-mass@${t}`] = s.mass
    out[`condensed-share@${t}`] = s.condensed
    out[`central-count@${t}`] = s.centralFlagged
    out[`central-hole-fed-share@${t}`] = s.censusFed
    out[`central-census-total-share@${t}`] = s.censusTotal
    out[`central-hole-total-share@${t}`] = s.centralTotal
    out[`hole-offset@${t}`] = s.offset
    out[`stars-eaten@${t}`] = s.starsEaten
    out[`vented-to-void@${t}`] = s.vented
    out[`jet-dust@${t}`] = s.jetDust
    out[`momentum-drift@${t}`] = s.momentum
  }
  return out
}

const CHECKPOINT_SECONDS = 600

function countKind(region: Region, kind: number): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

function galaxyStats(region: Region, found: Clump[], kinds: readonly number[]): { largest: number; inHalos: number } {
  const { bodies } = region
  const perHalo = found.map(() => 0)
  let stars = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (!kinds.includes(bodies.kind[i])) {
      continue
    }
    stars++
    let hit = false
    found.forEach((h, k) => {
      if (Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy) < h.radius90) {
        perHalo[k]++
        hit = true
      }
    })
    if (hit) {
      inside++
    }
  }
  return {
    largest: perHalo.reduce((best, n) => Math.max(best, n), 0),
    inHalos: stars === 0 ? 0 : inside / stars,
  }
}

function inAnyHalo(found: Clump[], x: number, y: number): boolean {
  return found.some((h) => Math.hypot(x - h.cx, y - h.cy) < h.radius90)
}

function gasInHalos(region: Region, found: Clump[]): number {
  const { bodies } = region
  let total = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    total++
    if (inAnyHalo(found, bodies.x[i], bodies.y[i])) {
      inside++
    }
  }
  return total === 0 ? 0 : inside / total
}

function massByKind(region: Region): KindMass {
  const { bodies } = region
  const totals: KindMass = { dust: 0, star: 0, bh: 0, compact: 0, dm: 0 }
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind === Kind.Dust) {
      totals.dust += bodies.mass[i]
    } else if (kind === Kind.Star) {
      totals.star += bodies.mass[i]
    } else if (kind === Kind.BlackHole) {
      totals.bh += bodies.mass[i]
    } else if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
      totals.compact += bodies.mass[i]
    } else if (kind === Kind.DarkMatter) {
      totals.dm += bodies.mass[i]
    }
  }
  return totals
}

function starMasses(region: Region): number[] {
  const { bodies } = region
  const out: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Star) {
      out.push(bodies.mass[i])
    }
  }
  return out
}

function holeStats(region: Region, found: Clump[]): HoleStats {
  const { bodies } = region
  let count = 0
  let mass = 0
  let largest = 0
  let largestIndex = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    count++
    mass += bodies.mass[i]
    if (bodies.mass[i] > largest) {
      largest = bodies.mass[i]
      largestIndex = i
    }
  }
  const top = found[0]
  const atLargestHalo =
    largestIndex < 0 || top === undefined
      ? null
      : Math.hypot(bodies.x[largestIndex] - top.cx, bodies.y[largestIndex] - top.cy) < top.radius90
  return { count, mass, largest, atLargestHalo }
}

function fofClump(h: Halo): Clump {
  return { cx: h.cx, cy: h.cy, mass: h.mass, count: h.members.length, radius90: h.radius90, rt: null }
}

function r90Fraction(): number {
  let lo = 0
  let hi = 1
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2
    if (enclosedFraction(mid) < 0.9) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return hi
}

function recordClumps(region: Region): Clump[] {
  const { bodies } = region
  const out: Clump[] = []
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a < 0) {
      continue
    }
    out.push({
      cx: bodies.x[a],
      cy: bodies.y[a],
      mass: rec.M,
      count: rec.grainsAbsorbed + rec.members.length,
      radius90: rec.r_t * r90Fraction(),
      rt: rec.r_t,
    })
  }
  return out
}

function leftoverClumps(region: Region, records: Clump[]): Clump[] {
  const { bodies } = region
  const bound = new Set<number>(haloRecords(region).flatMap((rec: HaloRecord) => rec.members))
  const rows: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.DarkMatter && !bound.has(bodies.id[i])) {
      rows.push(i)
    }
  }
  if (rows.length === 0) {
    return []
  }
  const xs = Float64Array.from(rows, (i) => bodies.x[i])
  const ys = Float64Array.from(rows, (i) => bodies.y[i])
  const ms = Float64Array.from(rows, (i) => bodies.mass[i])
  const ids = Float64Array.from(rows, (i) => bodies.id[i])
  const { groups } = friendsOfFriends(xs, ys, ids, HALO_LINKING * spacingOf(bodies, Kind.DarkMatter))
  const out: Clump[] = []
  for (const group of groups) {
    if (group.length < HALO_MIN_MEMBERS) {
      continue
    }
    let mass = 0
    let sx = 0
    let sy = 0
    for (const k of group) {
      mass += ms[k]
      sx += ms[k] * xs[k]
      sy += ms[k] * ys[k]
    }
    const cx = mass > 0 ? sx / mass : 0
    const cy = mass > 0 ? sy / mass : 0
    if (records.some((r) => r.rt !== null && Math.hypot(cx - r.cx, cy - r.cy) < r.rt)) {
      continue
    }
    out.push({
      cx,
      cy,
      mass,
      count: group.length,
      radius90: quantile(group.map((k) => Math.hypot(xs[k] - cx, ys[k] - cy)), 0.9),
      rt: null,
    })
  }
  return out
}

function haloCatalog(region: Region): Clump[] {
  if (!Object.hasOwn(region.featureState, HALOS_FEATURE_ID)) {
    return halos(region.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).map(fofClump)
  }
  const records = recordClumps(region)
  return [...records, ...leftoverClumps(region, records)]
}

function absorbedGrains(region: Region): number {
  return haloRecords(region).reduce((sum, rec) => sum + rec.grainsAbsorbed, 0)
}

function boundMassOf(region: Region): number {
  return haloRecords(region).reduce((sum, rec) => sum + rec.M, 0)
}

function ventedOf(region: Region): number {
  return capActive(region) ? capState(region).ventedToVoid : 0
}

function snapshotOf(region: Region): Snapshot {
  const found = haloCatalog(region)
  const galaxy = galaxyStats(region, found, [Kind.Star])
  const stellarGalaxy = galaxyStats(region, found, STELLAR_KINDS)
  const inflow = region.featureState.inflow as { inflowMass: number } | undefined
  const dmTotal = countKind(region, Kind.DarkMatter) + absorbedGrains(region)
  const dmMembers = found.reduce((sum, h) => sum + h.count, 0)
  return {
    halos: found,
    bound: boundMassOf(region),
    vented: ventedOf(region),
    stars: countKind(region, Kind.Star),
    whiteDwarfs: countKind(region, Kind.WhiteDwarf),
    neutronStars: countKind(region, Kind.NeutronStar),
    stellar: STELLAR_KINDS.reduce((sum, kind) => sum + countKind(region, kind), 0),
    dust: dustCount(region),
    cap: dustCap(region),
    inflowMass: inflow?.inflowMass ?? 0,
    bodies: region.bodies.count,
    largestGalaxy: galaxy.largest,
    starsInHalos: galaxy.inHalos,
    largestStellar: stellarGalaxy.largest,
    stellarInHalos: stellarGalaxy.inHalos,
    dmTotal,
    gasInHalos: gasInHalos(region, found),
    dmInHalos: dmTotal === 0 ? 0 : dmMembers / dmTotal,
    masses: massByKind(region),
    holes: holeStats(region, found),
  }
}

function deathCount(l: StarLedger): number {
  return l.deathWhiteDwarf + l.deathNeutronStar + l.deathBlackHole
}

function expectedStars(r: SeedResult): number {
  const l = r.ledger
  return (
    (r.snapshots.get(0)?.stars ?? 0) +
    r.births +
    l.remnantStars -
    l.starStarRemovals -
    l.blackHoleAbsorbed -
    l.otherRemovals -
    deathCount(l)
  )
}

function initialMass(): number {
  const cosmic = scaledCosmic()
  return cosmic.dmCount * cosmic.dmMass + cosmic.gasCount * cosmic.gasMass
}

function massResidual(s: Snapshot): number {
  const total = s.masses.dust + s.masses.star + s.masses.bh + s.masses.compact + s.masses.dm + s.bound + s.vented
  return total - (initialMass() + s.inflowMass)
}

function nearestSnapshot(snapshots: Map<number, Snapshot>, t: number): Clump[] {
  const last = Math.max(...snapshots.keys())
  const key = Math.min(last, Math.round(t / SNAP_SECONDS) * SNAP_SECONDS)
  return snapshots.get(key)?.halos ?? []
}

interface Point {
  t: number
  x: number
  y: number
}

function countInHalos(snapshots: Map<number, Snapshot>, events: Point[]): number {
  return events.filter((e) => inAnyHalo(nearestSnapshot(snapshots, e.t), e.x, e.y)).length
}

function kindLabel(kind: number): string {
  if (kind < 0) {
    return 'none'
  }
  return Object.entries(Kind).find(([, v]) => v === kind)?.[0] ?? String(kind)
}

interface Dynamics {
  rHalf: number
  starSpin: number
  gasSpin: number
}

function largestGalaxy(region: Region, found: Clump[]): Clump | undefined {
  const { bodies } = region
  let best: Clump | undefined
  let bestCount = -1
  for (const h of found) {
    let count = 0
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] === Kind.Star && Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy) < h.radius90) {
        count++
      }
    }
    if (count > bestCount) {
      bestCount = count
      best = h
    }
  }
  return best
}

function membersInside(region: Region, h: Clump, kind: number): number[] {
  const { bodies } = region
  const out: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind && Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy) < h.radius90) {
      out.push(i)
    }
  }
  return out
}

function galaxyDynamics(region: Region, found: Clump[]): Dynamics {
  const { bodies } = region
  const top = largestGalaxy(region, found)
  if (top === undefined) {
    return { rHalf: NaN, starSpin: NaN, gasSpin: NaN }
  }
  const stars = membersInside(region, top, Kind.Star)
  const gas = membersInside(region, top, Kind.Dust)
  return {
    rHalf: halfMassRadius(bodies, stars),
    starSpin: spinOf(bodies, stars),
    gasSpin: spinOf(bodies, gas),
  }
}

function haloGasDensity(region: Region, found: Clump[]): number {
  const usable = found.filter((h) => h.radius90 > 0)
  return median(usable.map((h) => membersInside(region, h, Kind.Dust).reduce((sum, i) => sum + region.bodies.mass[i], 0) / (Math.PI * h.radius90 * h.radius90)))
}

function ledgerRecord(region: Region, starBorn: number, initialHoleMass: number): LedgerRecord {
  return {
    t: region.time,
    starBorn,
    living: starMasses(region),
    holeMass: massByKind(region).bh,
    holes: countKind(region, Kind.BlackHole),
    initialHoleMass,
    vented: ventedOf(region),
    ledger: cloneLedger(region),
  }
}

function quantiles(values: number[]): Quantiles {
  return {
    n: values.length,
    p10: quantile(values, 0.1),
    p50: quantile(values, 0.5),
    p90: quantile(values, 0.9),
    max: values.length === 0 ? NaN : Math.max(...values),
  }
}

function recordJson(r: SeedResult, record: LedgerRecord): Record<string, unknown> {
  const l = record.ledger
  const swallowed = l.blackHoleAbsorbedMass + l.holeSwallowedDustMass + l.holeSwallowedOtherMass
  const pathSum = l.births.pairs + l.births.accretion + l.births.sweep + l.births.grid + l.births.jeans + l.births.remnant
  return {
    seed: r.seed,
    t: record.t,
    starBornEvents: record.starBorn,
    births: { ...l.births, total: pathSum },
    birthMass: quantiles(l.birthMasses),
    remnants: {
      created: { whiteDwarf: l.deathWhiteDwarf, neutronStar: l.deathNeutronStar },
      removed: { ...l.remnantRemovals, total: l.remnantRemovalAges.length },
      removedAge: quantiles(l.remnantRemovalAges),
    },
    living: quantiles(record.living),
    bh: {
      holes: record.holes,
      mass: record.holeMass,
      initialMass: record.initialHoleMass,
      formations: l.holeFormations,
      formedMass: l.holeFormedMass,
      formationsFromLog: r.log.filter((c) => c.t <= record.t && c.remnantKind === Kind.BlackHole).length,
      swallowedStars: { count: l.blackHoleAbsorbed, mass: l.blackHoleAbsorbedMass },
      swallowedDust: { count: l.holeSwallowedDust, mass: l.holeSwallowedDustMass },
      swallowedOther: { count: l.holeSwallowedOther, mass: l.holeSwallowedOtherMass },
      merges: { count: l.holeMerges, mass: l.holeMergedMass },
      outflow: { count: l.holeOutflowParcels, mass: l.holeOutflowMass },
      stellar: { count: l.stellarHoles, mass: l.stellarHoleMass },
      residual: record.holeMass - (record.initialHoleMass + l.holeFormedMass + l.stellarHoleMass + swallowed - l.holeOutflowMass - record.vented),
    },
    stellar: {
      deaths: { whiteDwarf: l.deathWhiteDwarf, neutronStar: l.deathNeutronStar, blackHole: l.deathBlackHole },
      ejectaMass: l.deathEjectaMass,
      joinedMass: l.deathJoinedMass,
      remnantMass: l.deathRemnantMass,
      supernovae: l.supernovae,
      firstSupernova: l.firstSupernovaTime,
      reignitions: l.reignitions,
    },
  }
}

function traceLine(r: SeedResult): string {
  const snapshots = [...r.snapshots].map(([t, s]) => ({
    t,
    cap: s.cap,
    dust: s.dust,
    stars: s.stars,
    stellar: s.stellar,
    halos: s.halos.length,
    largestGalaxy: s.largestGalaxy,
    largestStellar: s.largestStellar,
    starsInHalos: s.starsInHalos,
    bodies: s.bodies,
    bh: s.masses.bh,
    star: s.masses.star,
  }))
  const exits600 = r.records[0]?.ledger.starExits ?? []
  return `lb-trace ${JSON.stringify({ seed: r.seed, collisions: r.log.map((c) => c.t), exits600, stepMs: r.stepMs, maxBlockMs: r.maxBlockMs, snapshots })}`
}

function runSeed(seed: number): SeedResult {
  const region = createGameRegion(seed, { disable: DISABLE })
  region.enqueue({ type: 'bang' })

  const totalSteps = Math.round(SIM_SECONDS / GAME_SIM.dt)
  const snapEvery = Math.round(SNAP_SECONDS / GAME_SIM.dt)
  const blockSteps = Math.round(CHECK_SECONDS / GAME_SIM.dt)
  const checkpointSteps = Math.round(CHECKPOINT_SECONDS / GAME_SIM.dt)
  const sampleSteps = Math.round(0.5 / GAME_SIM.dt)
  const probe = new PassProbe(sampleSteps * GAME_SIM.dt)
  let alive600: StarSample[] = []
  let systems600: SystemsSample = systemsSample(region)
  const records: LedgerRecord[] = []
  const snapshots = new Map<number, Snapshot>([[0, snapshotOf(region)]])
  const groupSamples = new Map<number, GroupSample>()
  const haloSamples = new Map<number, HaloSample>()
  const pairs: PairTracker = { open: new Map(), longest: 0 }
  let p0: Momentum = { px: 0, py: 0, speed: 0 }
  const groupSteps = new Map<number, number>(
    GROUP_SAMPLES.filter((t) => t <= SIM_SECONDS).map((t): [number, number] => [Math.round(t / GAME_SIM.dt), t]),
  )
  const initialHoleMass = snapshots.get(0)?.masses.bh ?? 0
  const births: Birth[] = []
  const deaths: { t: number; mass: number }[] = []
  const collisions: Collision[] = []
  const remnants = new Map<string, number>()
  let firstStar = Infinity
  let capMax = Infinity
  let stepMs = 0
  let blockMs = 0
  let maxBlockMs = 0
  let windowMs = 0
  let windowSteps = 0

  for (let s = 1; s <= totalSteps; s++) {
    const started = performance.now()
    region.step()
    const spent = performance.now() - started
    stepMs += spent
    blockMs += spent
    if (TIME_FROM !== undefined && region.time >= TIME_FROM) {
      windowMs += spent
      windowSteps++
    }
    if (s % blockSteps === 0) {
      maxBlockMs = Math.max(maxBlockMs, blockMs / blockSteps)
      blockMs = 0
    }
    if (s === 1) {
      p0 = momentumOf(region)
    }
    if (s % sampleSteps === 0) {
      probe.sample(region)
      trackPairs(region, pairs)
    }
    for (const event of region.events.drain()) {
      if (event.type === 'starDied') {
        deaths.push({ t: event.time, mass: event.mass })
      }
      if (event.type === 'starBorn') {
        if (firstStar === Infinity) {
          firstStar = region.time
        }
        births.push({ t: event.time, x: event.x, y: event.y })
      }
      if (event.type === 'starCollision') {
        collisions.push({
          t: event.time,
          x: event.x,
          y: event.y,
          remnantKind: event.remnantKind,
          mass: event.mass,
          youngAge: event.youngAge,
          oldAge: event.oldAge,
          speedRatio: event.speedRatio,
          holeDistance: event.holeDistance,
        })
        const label = kindLabel(event.remnantKind)
        remnants.set(label, (remnants.get(label) ?? 0) + 1)
      }
    }
    if (capMax === Infinity && dustCap(region) >= LIMITS.maxDust) {
      capMax = region.time
    }
    if (s % snapEvery === 0) {
      snapshots.set(Math.round(region.time), snapshotOf(region))
    }
    const groupAt = groupSteps.get(s)
    if (groupAt !== undefined) {
      groupSamples.set(groupAt, starGroupSample(region))
      haloSamples.set(groupAt, haloSampleOf(region, p0))
    }
    if (s === checkpointSteps) {
      records.push(ledgerRecord(region, births.length, initialHoleMass))
      alive600 = starsAt(region)
      systems600 = systemsSample(region)
    }
  }

  const end = snapshotOf(region)
  const ledger = cloneLedger(region)
  finishPairs(region, pairs)
  const systemsEnd = systemsSample(region)
  return {
    seed,
    firstStar,
    capMax,
    deaths,
    births: births.length,
    inBirths: countInHalos(snapshots, births),
    collisions: collisions.length,
    inCollisions: countInHalos(snapshots, collisions),
    remnants,
    log: collisions,
    snapshots,
    end,
    endStarMasses: starMasses(region),
    stepMs: stepMs / totalSteps,
    maxBlockMs: maxBlockMs > 0 ? maxBlockMs : stepMs / totalSteps,
    dynamics: galaxyDynamics(region, end.halos),
    haloDensity: haloGasDensity(region, end.halos),
    ledger,
    windowStepMs: windowSteps > 0 ? windowMs / windowSteps : NaN,
    windowSteps,
    records: [...records, ledgerRecord(region, births.length, initialHoleMass)],
    survival: survivalOf(seed, region, ledger, probe, alive600),
    systems600,
    systemsEnd,
    world: worldMetrics(region, end.halos),
    groupSamples,
    haloSamples,
    pairTime: pairs.longest,
    capSplit: capActive(region) ? structuredClone(capState(region)) : undefined,
    envelope: { ...envelopeLedgerOf(region) },
  }
}

function quantile(values: number[], q: number): number {
  if (values.length === 0) {
    return NaN
  }
  const sorted = [...values].sort((a, b) => a - b)
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  if (sorted[lo] === sorted[hi]) {
    return sorted[lo]
  }
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

function median(values: number[]): number {
  return quantile(values, 0.5)
}

function formatTime(seconds: number): string {
  return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : 'none'
}

function formatFraction(value: number | undefined): string {
  return value === undefined || Number.isNaN(value) ? 'n/a' : value.toFixed(3)
}

function fmt(x: number): string {
  if (Number.isNaN(x)) {
    return 'n/a'
  }
  if (!Number.isFinite(x)) {
    return x > 0 ? 'never' : '-inf'
  }
  return Number.isInteger(x) ? String(x) : x.toFixed(3)
}

function snapAt(r: SeedResult, t: number): Snapshot | undefined {
  return r.snapshots.get(t)
}

function largestShare(s: Snapshot | undefined): number {
  if (s === undefined || s.dmTotal === 0) {
    return NaN
  }
  const top = s.halos[0]
  return top === undefined ? 0 : top.count / s.dmTotal
}

function topCounts(s: Snapshot | undefined): string {
  return `[${(s?.halos.slice(0, 3) ?? []).map((h) => h.count).join(' ')}]`
}

function formatRemnants(map: Map<string, number>): string {
  return [...map.entries()].map(([k, v]) => `${k}:${v}`).join(' ') || 'none'
}

interface LogStats {
  young: number
  nearBh: number
  mass: number
  speed: number
  oldAge: number
}

function logStats(log: Collision[]): LogStats {
  const n = log.length
  return {
    young: n === 0 ? NaN : log.filter((c) => c.youngAge < YOUNG_AGE).length / n,
    nearBh: n === 0 ? NaN : log.filter((c) => c.holeDistance < NEAR_HOLE).length / n,
    mass: median(log.map((c) => c.mass)),
    speed: median(log.map((c) => c.speedRatio)),
    oldAge: median(log.map((c) => c.oldAge)),
  }
}

function formatLog(s: LogStats): string {
  return `young<${YOUNG_AGE}s ${formatFraction(s.young)} nearBH<${NEAR_HOLE} ${formatFraction(s.nearBh)} mass-med ${fmt(s.mass)} speed/esc-med ${formatFraction(s.speed)} old-age-med ${fmt(s.oldAge)}`
}

function checkpointMetrics(r: SeedResult, t: number): Record<string, number> {
  const snap = t === SIM_SECONDS ? r.end : snapAt(r, t)
  const record = r.records.find((rec) => Math.abs(rec.t - t) < 0.5)
  if (snap === undefined || record === undefined) {
    return {}
  }
  const baryons = snap.masses.dust + snap.masses.star + snap.masses.bh + snap.masses.compact
  const l = record.ledger
  return {
    [`share-bh@${t}`]: snap.masses.bh / baryons,
    [`bh-mass@${t}`]: snap.masses.bh,
    [`bh-formed@${t}`]: l.holeFormedMass,
    [`bh-swallowed-stars@${t}`]: l.blackHoleAbsorbedMass,
    [`bh-swallowed-dust@${t}`]: l.holeSwallowedDustMass,
    [`bh-swallowed-other@${t}`]: l.holeSwallowedOtherMass,
    [`bh-outflow@${t}`]: l.holeOutflowMass,
    [`bh-stellar@${t}`]: l.stellarHoleMass,
    [`stars@${t}`]: snap.stars,
    [`stellar-objects@${t}`]: snap.stellar,
    [`compact-mass@${t}`]: snap.masses.compact,
    [`largest-galaxy@${t}`]: snap.largestGalaxy,
    [`largest-stellar@${t}`]: snap.largestStellar,
    [`stars-in-halos@${t}`]: snap.starsInHalos,
    [`stellar-in-halos@${t}`]: snap.stellarInHalos,
    [`deaths@${t}`]: deathCount(l),
    [`wd-deaths@${t}`]: l.deathWhiteDwarf,
    [`ns-deaths@${t}`]: l.deathNeutronStar,
    [`bh-deaths@${t}`]: l.deathBlackHole,
    [`supernovae@${t}`]: l.supernovae,
    [`reignitions@${t}`]: l.reignitions,
    [`ejecta-mass@${t}`]: l.deathEjectaMass,
    [`joined-mass@${t}`]: l.deathJoinedMass,
    [`collisions@${t}`]: r.log.filter((c) => c.t <= t + 0.5).length,
    [`bodies@${t}`]: snap.bodies,
    [`dust@${t}`]: snap.dust,
    [`cap@${t}`]: snap.cap,
  }
}

function capMetrics(r: SeedResult): Record<string, number> {
  const c = r.capSplit
  if (c === undefined) {
    return {}
  }
  const counts = c.centralLog.map((entry) => entry[1])
  const out: Record<string, number> = {
    'central-count-med': median(counts),
    'central-count-max': counts.length === 0 ? NaN : Math.max(...counts),
    'merged-mass': c.mergedMass,
    'vented-total': c.ventedToVoid,
  }
  for (const k of Object.keys(c.ventBy) as Source[]) {
    out[`vented-${k}`] = c.ventBy[k]
  }
  for (const k of Object.keys(c.eatenBy) as EaterClass[]) {
    out[`eaten-${k}`] = c.eatenBy[k].count
    out[`eaten-mass-${k}`] = c.eatenBy[k].mass
  }
  const refused = Object.values(c.refusedBy).reduce((sum, t) => sum + t.count, 0)
  out.refusals = refused
  out['refusals-per-s'] = refused / SIM_SECONDS
  return out
}

function seedMetrics(r: SeedResult): Record<string, number> {
  const { masses: m, holes: h } = r.end
  const baryons = m.dust + m.star + m.bh + m.compact
  const stats = logStats(r.log)
  return {
    ...checkpointMetrics(r, CHECKPOINT_SECONDS),
    ...checkpointMetrics(r, SIM_SECONDS),
    ...groupMetrics(r.groupSamples),
    ...haloMetrics(r.haloSamples, r.pairTime),
    ...capMetrics(r),
    'first-star': r.firstStar,
    'first-supernova': r.ledger.firstSupernovaTime < 0 ? Infinity : r.ledger.firstSupernovaTime,
    'cap-max': r.capMax,
    'stars@300': snapAt(r, 300)?.stars ?? NaN,
    'stars@end': r.end.stars,
    'largest-galaxy': r.end.largestGalaxy,
    'stars-in-halos': r.end.starsInHalos,
    'gas-in-halos': r.end.gasInHalos,
    collisions: r.collisions,
    bodies: r.end.bodies,
    'bh-count': h.count,
    'bh-mass': h.mass,
    'share-dust': m.dust / baryons,
    'share-star': m.star / baryons,
    'share-bh': m.bh / baryons,
    'star-mass-p50': quantile(r.endStarMasses, 0.5),
    'star-mass-p90': quantile(r.endStarMasses, 0.9),
    'bh-formations': r.log.filter((c) => c.remnantKind === Kind.BlackHole).length,
    'bh-absorbed': r.ledger.blackHoleAbsorbed,
    'impact-comet-count': r.ledger.impactFeed.comet.count,
    'impact-comet-mass': r.ledger.impactFeed.comet.mass,
    'impact-planet-count': r.ledger.impactFeed.planet.count,
    'impact-planet-mass': r.ledger.impactFeed.planet.mass,
    'impact-rocky-count': r.ledger.impactFeed.rockyDust.count,
    'impact-rocky-mass': r.ledger.impactFeed.rockyDust.mass,
    'young-under-10s': stats.young,
    'near-bh-20': stats.nearBh,
    'collision-mass-med': stats.mass,
    'collision-speed-med': stats.speed,
    'collision-old-age-med': stats.oldAge,
    'r-half': r.dynamics.rHalf,
    'star-vrot-sigma': r.dynamics.starSpin,
    'gas-vrot-sigma': r.dynamics.gasSpin,
    'halo-gas-density': r.haloDensity,
    'max-ms-step': r.maxBlockMs,
  }
}

function growthMetrics(r: SeedResult): Record<string, number> {
  const at = (t: number): Snapshot | undefined => (t > SIM_SECONDS ? undefined : t === SIM_SECONDS ? r.end : snapAt(r, t))
  const out: Record<string, number> = {}
  for (const t of [600, 1200, 2400]) {
    const snap = at(t)
    out[`stars@${t}`] = snap?.stars ?? NaN
    out[`dust@${t}`] = snap?.dust ?? NaN
    out[`bodies@${t}`] = snap?.bodies ?? NaN
    out[`cap@${t}`] = snap?.cap ?? NaN
    out[`largest-group@${t}`] = r.groupSamples.has(t) ? largestGroupOf(r.groupSamples.get(t) as GroupSample).length : NaN
    out[`stars-in-groups@${t}`] = r.groupSamples.has(t) ? (r.groupSamples.get(t) as GroupSample).groups.reduce((sum, g) => sum + g.length, 0) : NaN
  }
  const final = at(2400)
  out['remnant-wd@2400'] = final?.whiteDwarfs ?? NaN
  out['remnant-ns@2400'] = final?.neutronStars ?? NaN
  out['remnant-bh@2400'] = final?.holes.count ?? NaN
  const window = r.deaths.filter((d) => d.t >= 1200 && d.t <= 2400).map((d) => d.mass)
  out['death-count-1200-2400'] = window.length
  out['death-mass-med'] = median(window)
  out['death-mass-msun-med'] = median(window) / 12
  out['deaths@2400'] = deathCount(r.ledger)
  out['supernovae'] = r.ledger.supernovae
  out['central-hole-mass'] = r.end.holes.largest
  const cohort = cohortOf(r.groupSamples)
  out['cohort-alive'] = cohort.alive
  out['cohort-near'] = cohort.near
  out['star-star-collisions'] = r.collisions
  out['cap-max'] = r.capMax
  out['ms-step'] = r.stepMs
  return out
}

function impactLine(r: SeedResult): string {
  const feed = r.ledger.impactFeed
  return `impact-feed seed ${r.seed} comet ${feed.comet.count}/${fmt(feed.comet.mass)} planet ${feed.planet.count}/${fmt(feed.planet.mass)} rocky-dust ${feed.rockyDust.count}/${fmt(feed.rockyDust.mass)}`
}

function formatSeed(r: SeedResult): string {
  const mid = snapAt(r, 300)
  const share300 = largestShare(mid)
  const share600 = largestShare(r.end)
  const haloTarget = share600 >= TARGET.haloShare && r.end.halos.length >= TARGET.haloCountMin && r.end.halos.length <= TARGET.haloCountMax && share600 > share300
  return [
    `seed ${r.seed}`,
    `first-star ${formatTime(r.firstStar)}`,
    `cap-max ${formatTime(r.capMax)}`,
    `starBorn ${r.births}`,
    `collisions ${r.collisions}`,
    `births in/out ${r.inBirths}/${r.births - r.inBirths}`,
    `collisions in/out ${r.inCollisions}/${r.collisions - r.inCollisions}`,
    `remnants ${formatRemnants(r.remnants)}`,
    `halos@300 ${mid?.halos.length ?? 'n/a'}`,
    `halos@${SIM_SECONDS} ${r.end.halos.length}`,
    `largest-share@300 ${formatFraction(share300)}`,
    `largest-share@${SIM_SECONDS} ${formatFraction(share600)}`,
    `top3@300 ${topCounts(mid)}`,
    `top3@${SIM_SECONDS} ${topCounts(r.end)}`,
    `gas-in-halos@${SIM_SECONDS} ${formatFraction(r.end.gasInHalos)}`,
    `dm-in-halos@${SIM_SECONDS} ${formatFraction(r.end.dmInHalos)}`,
    `halo-target ${haloTarget ? 'ok' : 'MISS'}`,
    `stars@120 ${snapAt(r, 120)?.stars ?? 'n/a'}`,
    `stars@300 ${mid?.stars ?? 'n/a'}`,
    `stars@${SIM_SECONDS} ${r.end.stars}`,
    `largest-galaxy@${SIM_SECONDS} ${r.end.largestGalaxy}`,
    `stars-in-halos@${SIM_SECONDS} ${r.end.starsInHalos.toFixed(3)}`,
    `cap@${SIM_SECONDS} ${r.end.cap}`,
    `dust@${SIM_SECONDS} ${r.end.dust}`,
    `inflow-mass@${SIM_SECONDS} ${r.end.inflowMass.toFixed(1)}`,
    `bodies@${SIM_SECONDS} ${r.end.bodies}`,
    `${r.stepMs.toFixed(3)} ms/step`,
  ].join('  ')
}

function knobSummary(): string {
  return [
    `stellar ${STELLAR.enabled ? 'on' : 'off'} tau ${STELLAR.tauRef} massRef ${STELLAR.massRef} exp ${STELLAR.exponent} minLife ${STELLAR.minLifetime} giant ${STELLAR.giantFrom} wdMax ${STELLAR.wdMax} nsMax ${STELLAR.nsMax} bhFrac ${STELLAR.bhFraction} nebula ${STELLAR.nebulaSpeed} sn ${STELLAR.supernovaSpeed} rateHz ${STELLAR.rateHz}`,
    `res ${RES}  dark-matter ${scaledCosmic().dmCount} x ${COSMIC.dmMass}  gas ${scaledCosmic().gasCount} x ${COSMIC.gasMass}  mass-total ${initialMass().toFixed(1)}  maxDust ${LIMITS.maxDust} maxBodies ${LIMITS.maxBodies}  ejecta ${DUST_CAP.ejectaMinMass}-${DUST_CAP.ejectaMaxMass}  inflow ${INFLOW.baseRate}/s parcel ${COSMIC.gasMass}  imf-min ${STAR_FORMATION.imfMinMass}`,
    `cosmic lambda[${COSMIC.minWavelength},${COSMIC.maxWavelength}] spectral ${COSMIC.spectralIndex} disp ${COSMIC.displacementRms} hubble ${COSMIC.hubbleFraction}`,
    `expansion lambda ${EXPANSION.lambda}`,
    `cap growth ${DUST_CAP.growth} ejecta floor ${DUST_CAP.ejectaSpeed} escape ${DUST_CAP.ejectaEscapeFactor}`,
    `starHitScale ${ACCRETION.starHitScale} starStick ${ACCRETION.starStick} settle ${ACCRETION.settleStart}-${ACCRETION.settleEnd} oldHit ${ACCRETION.oldHitFactor}`,
    `bh stick ${BLACK_HOLE.absorbStick} hit ${BLACK_HOLE.radiusScale} formMass ${BLACK_HOLE.formationMass} retain ${BLACK_HOLE.retain} jetSpeed ${BLACK_HOLE.jetSpeedFactor} jetSpread ${BLACK_HOLE.jetSpread} jetPrecess ${BLACK_HOLE.jetPrecess}`,
    `star-formation minDark ${STAR_FORMATION.minDarkMass} darkRadius ${STAR_FORMATION.darkRadius}`,
    `cooling minDark ${COOLING.minDarkMass} rateHz ${COOLING.rateHz} haloDrag ${COOLING.haloDrag} ${COOLING.haloDragMode} minDark ${COOLING.haloDragMinDark}`,
    `solver theta ${GAME_SIM.theta}`,
    `inflow mode ${INFLOW.mode} speed ${INFLOW.speedMode} baseRate ${INFLOW.baseRate} targets ${INFLOW.targets} haloDistance ${INFLOW.haloDistance} bound ${INFLOW.boundFactor} spin ${INFLOW.spinFactor}`,
    `gas ${COSMIC.gasCount} dust-dust ${ACCRETION.dustDust} cooling ${COOLING.mode} cell ${COOLING.cell} gridRate ${COOLING.gridRate}`,
    `feedback radius ${FEEDBACK.radius} age ${FEEDBACK.age}`,
    `star-formation ${STAR_FORMATION.mode} gridDensity ${STAR_FORMATION.gridDensity} efficiency ${STAR_FORMATION.efficiency} timescale ${STAR_FORMATION.timescale} maxDisp ${STAR_FORMATION.maxDispersion} maxStar ${STAR_FORMATION.maxStarMass} gather ${STAR_FORMATION.gatherRadius} jeans ${STAR_FORMATION.jeansFactor}`,
    `pressure soundSpeed ${PRESSURE.soundSpeed} cell ${PRESSURE.cell} hii soundSpeed ${PRESSURE.hiiSoundSpeed} radius ${PRESSURE.hiiRadius} maxAge ${PRESSURE.hiiMaxAge}`,
  ].join('  |  ')
}

function envelopeLine(r: SeedResult): string {
  const e = r.envelope
  return `seed ${r.seed} envelope deaths ${e.deaths} zero-headroom ${e.zeroHeadroom} emitted ${e.emitted.toFixed(1)} deposited ${e.deposited.toFixed(1)} kept-on-remnant ${e.kept.toFixed(1)}`
}

function ledgerLine(r: SeedResult): string {
  const l = r.ledger
  const expected = expectedStars(r)
  const h = r.end.holes
  const m = r.end.masses
  const massRes = massResidual(r.end)
  return [
    `seed ${r.seed} ledger`,
    `starBorn ${r.births}`,
    `remnant-stars +${l.remnantStars}`,
    `starStar -${l.starStarRemovals}`,
    `bh-absorbed -${l.blackHoleAbsorbed}`,
    `remnant-created wd ${l.deathWhiteDwarf} ns ${l.deathNeutronStar}`,
    `remnant-removed star -${l.remnantRemovals.star} bh -${l.remnantRemovals.blackHole} remnant -${l.remnantRemovals.remnant} other -${l.remnantRemovals.other} age p50 ${fmt(quantile(l.remnantRemovalAges, 0.5))} max ${fmt(Math.max(...l.remnantRemovalAges))}`,
    `bh-outflow -${l.holeOutflowParcels} (${l.holeOutflowMass.toFixed(1)})`,
    `other -${l.otherRemovals}`,
    `deaths -${deathCount(l)} (wd ${l.deathWhiteDwarf} ns ${l.deathNeutronStar} bh ${l.deathBlackHole}) ejecta ${l.deathEjectaMass.toFixed(1)} joined ${l.deathJoinedMass.toFixed(1)} supernovae ${l.supernovae} first-sn ${l.firstSupernovaTime.toFixed(2)} reignitions ${l.reignitions}`,
    `stellar-holes ${l.stellarHoles} (${l.stellarHoleMass.toFixed(1)}) hole-residual ${(r.end.masses.bh - ((r.snapshots.get(0)?.masses.bh ?? 0) + l.holeFormedMass + l.stellarHoleMass + l.blackHoleAbsorbedMass + l.holeSwallowedDustMass + l.holeSwallowedOtherMass - l.holeOutflowMass - r.end.vented)).toFixed(6)}`,
    `expected ${expected}`,
    `stars@${SIM_SECONDS} ${r.end.stars}`,
    `remnants@${SIM_SECONDS} wd ${r.end.whiteDwarfs} ns ${r.end.neutronStars}`,
    `residual ${r.end.stars - expected}`,
    `bh-absorbed-mass ${l.blackHoleAbsorbedMass.toFixed(1)}`,
    `bh count ${h.count} mass ${h.mass.toFixed(1)} largest ${h.largest.toFixed(1)} largest-in-top-halo ${h.atLargestHalo ?? 'n/a'}`,
    `mass dust ${m.dust.toFixed(1)} star ${m.star.toFixed(1)} bh ${m.bh.toFixed(1)} dm ${m.dm.toFixed(1)} inflow ${r.end.inflowMass.toFixed(1)} residual ${massRes.toFixed(6)}`,
  ].join('  ')
}

function collisionLine(r: SeedResult): string {
  const starMass = r.endStarMasses
  return [
    `seed ${r.seed} collision-log`,
    formatLog(logStats(r.log)),
    `star-mass min ${fmt(Math.min(...starMass))} p50 ${fmt(quantile(starMass, 0.5))} p90 ${fmt(quantile(starMass, 0.9))} max ${fmt(Math.max(...starMass))}`,
    `bh-formations ${r.log.filter((c) => c.remnantKind === Kind.BlackHole).length}`,
  ].join('  ')
}

function capLines(r: SeedResult): string[] {
  const c = r.capSplit
  if (c === undefined) {
    return []
  }
  const sources = Object.keys(c.ventBy) as Source[]
  const classes = Object.keys(c.eatenBy) as EaterClass[]
  const refusedCount = Object.values(c.refusedBy).reduce((sum, t) => sum + t.count, 0)
  const refusedMass = Object.values(c.refusedBy).reduce((sum, t) => sum + t.mass, 0)
  const eatenCount = classes.reduce((sum, k) => sum + c.eatenBy[k].count, 0)
  const starMass = r.end.masses.star
  const lines = [
    `seed ${r.seed} vent-split total ${fmt(c.ventedToVoid)} x-star-mass ${fmt(c.ventedToVoid / starMass)} by-source ${sources.map((k) => `${k} ${fmt(c.ventBy[k])}`).join(' ')}`,
    `seed ${r.seed} eaten-split total ${eatenCount} vs ledger ${r.ledger.blackHoleAbsorbed} by-class ${classes.map((k) => `${k} ${c.eatenBy[k].count} (${fmt(c.eatenBy[k].mass)})`).join(' ')}`,
    `seed ${r.seed} refusals ${refusedCount} (${fmt(refusedCount / SIM_SECONDS)}/sim-s) bodies ${c.refusedIds.size} mass ${fmt(refusedMass)} excess-max ${fmt(c.excessMax)} by-class ${(Object.keys(c.refusedBy) as Array<keyof typeof c.refusedBy>).map((k) => `${k} ${c.refusedBy[k].count}`).join(' ')}`,
  ]
  for (const [t, s] of r.haloSamples) {
    const p = s.probe
    lines.push(
      p === undefined
        ? `seed ${r.seed} central-probe@${t} none`
        : `seed ${r.seed} central-probe@${t} hole ${p.hole} mass ${fmt(p.holeMass)} target ${fmt(p.target)} host ${fmt(p.host)} stellar-in-radius ${fmt(p.stellar)} radius ${fmt(p.radius)} distance ${fmt(p.distance)} central ${p.central} records ${p.records} host-share ${fmt(p.holeMass / p.stellar)}`,
    )
  }
  return lines
}

const HABITABLE_CLASSES: readonly string[] = ['ocean', 'temperate']
const HOLE_BINS = [150, 400, 1000, 2500] as const

function habitableWorlds(region: Region): number {
  return countWorlds(region, true)
}

function planetsPresent(region: Region): number {
  return countWorlds(region, false)
}

function countWorlds(region: Region, habitableOnly: boolean): number {
  if (!region.hasComponent(BINARY_COMPONENT)) {
    return countHabitable(region, () => null, habitableOnly)
  }
  const pairs = region.component<PairRecord>(BINARY_COMPONENT)
  return countHabitable(region, (id) => pairs.get(id) ?? null, habitableOnly)
}

function countHabitable(region: Region, pairOf: (id: number) => PairRecord | null, habitableOnly: boolean): number {
  const { bodies } = region
  let count = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    const id = bodies.id[i]
    const record = recordOf(region, id)
    if (record === undefined) {
      continue
    }
    const pair = pairOf(id)
    const lum = pair === null ? starLight(bodies.mass[i]).lum : systemLight(pair.mA, pair.mB, pair.regime, pair.stage as PairStageLabel)
    const range = pair === null ? undefined : stableRange(pair.a0, pair.e, pair.regime)
    for (const planet of systemOfStar(region.seed, id).planets) {
      if (lostCause(planet, record.mask, record.cut) !== null) {
        continue
      }
      if (range !== undefined && !keepsPlanet(range, planet.x)) {
        continue
      }
      if (!habitableOnly || HABITABLE_CLASSES.includes(planetStateFromLight(planet, lum).cls)) {
        count++
      }
    }
  }
  return count
}

function binaryTune(): void {
  const duration = env.DURATION !== undefined ? Number(env.DURATION) : 1200
  for (const seed of SEEDS) {
    const on = createGameRegion(seed, { threads: 0, binaries: true })
    const off = createGameRegion(seed, { threads: 0, binaries: false })
    on.enqueue({ type: 'bang' })
    off.enqueue({ type: 'bang' })
    let onMs = 0
    let offMs = 0
    let steps = 0
    let firstDivergence = -1
    let peakAccreting = 0
    let peakOwed = 0
    let typeIa = 0
    let runaways = 0
    const novaTimes = new Map<number, number[]>()
    const holeBins = HOLE_BINS.map(() => ({ all: 0, tidal: 0 }))
    const holeBin = (mass: number): number => {
      const bin = HOLE_BINS.findIndex((edge) => mass < edge)
      return bin < 0 ? HOLE_BINS.length - 1 : bin
    }
    while (on.time < duration) {
      const a = performance.now()
      on.step()
      onMs += performance.now() - a
      const b = performance.now()
      off.step()
      offMs += performance.now() - b
      steps++
      if (firstDivergence < 0 && steps % 10 === 0 && bodyStateHash(on.bodies) !== bodyStateHash(off.bodies)) {
        firstDivergence = on.time
      }
      let accreting = 0
      for (const [, record] of on.component<PairRecord>(BINARY_COMPONENT).entries()) {
        if (record.stage === 'accreting') {
          accreting++
        }
      }
      peakAccreting = Math.max(peakAccreting, accreting)
      for (const event of on.events.drain()) {
        if (event.type === 'nova') {
          const list = novaTimes.get(event.sysId) ?? []
          list.push(event.time)
          novaTimes.set(event.sysId, list)
        } else if (event.type === 'typeIa') {
          typeIa++
        } else if (event.type === 'blackHoleCapture') {
          const hole = on.bodies.indexOf(event.holeId)
          const bin = holeBin(hole < 0 ? 0 : on.bodies.mass[hole] - event.mass)
          holeBins[bin].all++
          if (event.tidal) {
            holeBins[bin].tidal++
          }
        }
      }
      off.events.drain()
    }
    const counters = binaryCounters(on)
    peakOwed = counters.owedPeak
    runaways = counters.runaways
    const recurrence = [...novaTimes.values()].flatMap((list) => list.slice(1).map((t, k) => t - list[k]))
    const onStars = Array.from({ length: on.bodies.count }, (_, i) => i).filter((i) => on.bodies.kind[i] === Kind.Star)
    const offStars = Array.from({ length: off.bodies.count }, (_, i) => i).filter((i) => off.bodies.kind[i] === Kind.Star)
    const olderOn = onStars.filter((i) => on.bodies.age[i] > 300).length
    const olderOff = offStars.filter((i) => off.bodies.age[i] > 300).length
    console.log(
      `binary-tune seed ${seed} t=${on.time.toFixed(0)}s steps ${steps}`,
    )
    console.log(
      `  born ${counters.born} by-mass <4 ${counters.bornByMass[0]} 4-8 ${counters.bornByMass[1]} 8-19 ${counters.bornByMass[2]} 19+ ${counters.bornByMass[3]} | close ${counters.bornByRegime.close} mid ${counters.bornByRegime.mid} wide ${counters.bornByRegime.wide}`,
    )
    console.log(
      `  accreting peak ${peakAccreting} started ${counters.accretionStarts} | common-envelopes ${counters.commonEnvelopes} wd-deaths ${counters.wdDeaths} pair-breaks ${counters.pairBreaks} runaways ${runaways}`,
    )
    console.log(
      `  novae ${counters.novae} first-nova ${counters.firstNovaTime < 0 ? 'none' : counters.firstNovaTime.toFixed(1)}s median-recurrence ${fmt(median(recurrence))}s typeIa ${typeIa} peak-owed ${peakOwed.toExponential(2)}`,
    )
    console.log(
      `  captures by hole mass ${HOLE_BINS.map((edge, k) => `<${edge}: ${holeBins[k].all} (tidal ${holeBins[k].tidal})`).join(', ')}`,
    )
    console.log(
      `  first divergence vs off ${firstDivergence < 0 ? 'none' : `${firstDivergence.toFixed(1)}s`} | mean step ms on ${(onMs / steps).toFixed(3)} off ${(offMs / steps).toFixed(3)} (+${(((onMs - offMs) / offMs) * 100).toFixed(1)}%)`,
    )
    console.log(
      `  planets present on ${planetsPresent(on)} off ${planetsPresent(off)} | habitable worlds on ${habitableWorlds(on)} off ${habitableWorlds(off)} | stars older than 300 s on ${olderOn} off ${olderOff}`,
    )
  }
}

if (env.BINARIES === '1') {
  binaryTune()
  process.exit(0)
}

function divergenceVsOff(seed: number): string {
  const on = createGameRegion(seed, { threads: 0 })
  const off = createGameRegion(seed, { threads: 0, halos: false, smbh: false })
  on.enqueue({ type: 'bang' })
  off.enqueue({ type: 'bang' })
  const totalSteps = Math.round(SIM_SECONDS / GAME_SIM.dt)
  for (let s = 1; s <= totalSteps; s++) {
    on.step()
    off.step()
    if (bodyStateHash(on.bodies) !== bodyStateHash(off.bodies)) {
      return `compare-off seed ${seed}: first divergence at ${on.time.toFixed(2)}s (step ${s})`
    }
  }
  return `compare-off seed ${seed}: identical to ${SIM_SECONDS}s`
}

const results: SeedResult[] = []
console.log(
  `tune: cosmic bang, ${SIM_SECONDS}s per seed, dt ${GAME_SIM.dt.toFixed(4)}, dark-matter ${scaledCosmic().dmCount}, seeds ${SEEDS.join(',')}, disable [${DISABLE.join(',')}]`,
)
console.log(`knobs: ${knobSummary()}`)
console.log(`star-growth keepBirthMass ${STAR_GROWTH.keepBirthMass ? 'on' : 'off'} protostarAge ${STAR_GROWTH.protostarAge} compactAccretes ${STAR_GROWTH.compactAccretes ? 'on' : 'off'} rockyShare ${STAR_GROWTH.rockyShare}`)
console.log(`switches: halos ${HALOS.enabled ? 'on' : 'off'} smbh ${SMBH.enabled ? 'on' : 'off'} rule ${SMBH.fullRule}`)
for (const seed of SEEDS) {
  const result = runSeed(seed)
  results.push(result)
  console.log(formatSeed(result))
  console.log(ledgerLine(result))
  console.log(envelopeLine(result))
  console.log(impactLine(result))
  console.log(collisionLine(result))
  for (const line of capLines(result)) {
    console.log(line)
  }
  for (const record of result.records) {
    console.log(`lb-ledger ${JSON.stringify(recordJson(result, record))}`)
  }
  console.log(`lb-survival ${JSON.stringify(result.survival)}`)
  console.log(`lb-world ${JSON.stringify({ seed: result.seed, scale: WORLD.scale, voidContrast: WORLD.voidContrast, ...result.world })}`)
  console.log(`lb-systems ${JSON.stringify({ seed: result.seed, enabled: PLANET_SYSTEMS.enabled, scale: STRIP.scale, k: STRIP.k, reach: stripReach(), at600: result.systems600, end: result.systemsEnd })}`)
  console.log(traceLine(result))
  if (env.COMPARE_OFF === '1') {
    console.log(divergenceVsOff(seed))
  }
  if (TIME_FROM !== undefined) {
    console.log(
      `seed ${result.seed} window t>=${TIME_FROM}s steps ${result.windowSteps} mean ${result.windowStepMs.toFixed(3)} ms/step bodies ${result.end.bodies}`,
    )
  }
}

const medFirst = median(results.map((r) => r.firstStar))
const med300 = median(results.map((r) => snapAt(r, 300)?.stars ?? NaN))
const medEnd = median(results.map((r) => r.end.stars))
const medGalaxy = median(results.map((r) => r.end.largestGalaxy))
const medInHalos = median(results.map((r) => r.end.starsInHalos))
const medBodies = median(results.map((r) => r.end.bodies))
const medCollisions = median(results.map((r) => r.collisions))
const medCapMax = median(results.map((r) => r.capMax))
const medShare300 = median(results.map((r) => largestShare(snapAt(r, 300))))
const medShare600 = median(results.map((r) => largestShare(r.end)))
const medHalos600 = median(results.map((r) => r.end.halos.length))
const medGas = median(results.map((r) => r.end.gasInHalos))
const medDm = median(results.map((r) => r.end.dmInHalos))
const medStepMs = median(results.map((r) => r.stepMs))

const verdict = (ok: boolean): string => (ok ? 'ok' : 'MISS')
const capText = (t: number): string => (Number.isFinite(t) ? t.toFixed(2) : 'never')
console.log(
  [
    'summary medians:',
    `first-star ${formatTime(medFirst)} [${verdict(medFirst >= TARGET.firstStarMin && medFirst <= TARGET.firstStarMax)} 10-90]`,
    `stars@300 ${med300} [${verdict(med300 >= TARGET.stars300)} >=40]`,
    `stars@${SIM_SECONDS} ${medEnd} [${verdict(medEnd >= TARGET.stars600)} >=100]`,
    `largest-galaxy@${SIM_SECONDS} ${medGalaxy} [${verdict(medGalaxy >= TARGET.galaxy600)} >=30]`,
    `stars-in-halos ${medInHalos.toFixed(3)} [${verdict(medInHalos >= TARGET.inHalos)} >=0.5]`,
    `collisions ${medCollisions} [${verdict(medCollisions >= TARGET.collisionsMin && medCollisions <= TARGET.collisionsMax)} 10-60]`,
    `cap-max ${capText(medCapMax)} [${verdict(!Number.isFinite(medCapMax) || medCapMax >= TARGET.capMax)} >=480 or never]`,
    `bodies@${SIM_SECONDS} ${medBodies} [${verdict(medBodies <= TARGET.bodies)} <=5000]`,
    `halo-share@300 ${medShare300.toFixed(3)} halo-share@${SIM_SECONDS} ${medShare600.toFixed(3)} [${verdict(medShare600 >= TARGET.haloShare && medShare600 > medShare300)} >=0.25 and growing]`,
    `halos@${SIM_SECONDS} ${medHalos600} [${verdict(medHalos600 >= TARGET.haloCountMin && medHalos600 <= TARGET.haloCountMax)} 3-8]`,
    `gas-in-halos ${medGas.toFixed(3)} dm-in-halos ${medDm.toFixed(3)}`,
    `starBorn median ${median(results.map((r) => r.births))}`,
    `collisions in median ${median(results.map((r) => r.inCollisions))}`,
    `births in median ${median(results.map((r) => r.inBirths))}`,
    `mean ms/step ${medStepMs.toFixed(3)}`,
  ].join('  |  '),
)
console.log(
  [
    'ledger medians:',
    `bh count ${median(results.map((r) => r.end.holes.count))}`,
    `bh mass ${median(results.map((r) => r.end.holes.mass)).toFixed(1)}`,
    `largest bh ${median(results.map((r) => r.end.holes.largest)).toFixed(1)}`,
    `bh-in-top-halo ${results.filter((r) => r.end.holes.atLargestHalo === true).length}/${results.length}`,
    `bh-absorbed-stars ${median(results.map((r) => r.ledger.blackHoleAbsorbed))}`,
    `star-star-removals ${median(results.map((r) => r.ledger.starStarRemovals))}`,
    `ledger residual max ${Math.max(...results.map((r) => Math.abs(r.end.stars - expectedStars(r))))}`,
    `mass residual max ${Math.max(...results.map((r) => Math.abs(massResidual(r.end)))).toFixed(6)}`,
  ].join('  |  '),
)

const groupRows = results.map((r) => groupMetrics(r.groupSamples))
console.log(
  [
    'star-group medians:',
    ...GROUP_SAMPLES.filter((t) => t <= SIM_SECONDS).map(
      (t) =>
        `@${t}s groups ${median(groupRows.map((row) => row[`star-groups@${t}`]))} largest ${median(groupRows.map((row) => row[`largest-group@${t}`]))} in-groups ${median(groupRows.map((row) => row[`stars-in-groups@${t}`]))} grains ${median(groupRows.map((row) => row[`grains@${t}`]))}`,
    ),
    `bound-retention ${formatFraction(median(groupRows.map((row) => row['bound-retention'])))} gone ${fmt(median(groupRows.map((row) => row['bound-gone'])))}`,
  ].join('  |  '),
)

const haloRows = results.map((r) => haloMetrics(r.haloSamples, r.pairTime))
const haloMed = (key: string): number => median(haloRows.map((row) => row[key]))
console.log(
  [
    'halo medians:',
    ...GROUP_SAMPLES.filter((t) => t <= SIM_SECONDS).map(
      (t) =>
        `@${t}s count ${fmt(haloMed(`halo-count@${t}`))} mass ${fmt(haloMed(`halo-mass@${t}`))} condensed ${formatFraction(haloMed(`condensed-share@${t}`))} central-total ${formatFraction(haloMed(`central-hole-total-share@${t}`))} offset ${formatFraction(haloMed(`hole-offset@${t}`))} eaten ${fmt(haloMed(`stars-eaten@${t}`))} vented ${fmt(haloMed(`vented-to-void@${t}`))} jet-dust ${fmt(haloMed(`jet-dust@${t}`))} drift ${formatFraction(haloMed(`momentum-drift@${t}`))}`,
    ),
    `hole-pair-time ${fmt(haloMed('hole-pair-time'))} field-ms n/a`,
  ].join('  |  '),
)

const perSeed = results.map(seedMetrics)
const metricKeys = Object.keys(perSeed[0] ?? {})
const spreadOf = (key: string): [number, number, number] => {
  const values = perSeed.map((row) => row[key])
  return [quantile(values, 0.5), quantile(values, 0.25), quantile(values, 0.75)]
}
console.log(`spread over ${results.length} seeds, median [p25-p75]:`)
for (const key of metricKeys) {
  const [med, p25, p75] = spreadOf(key)
  console.log(`  ${key} ${fmt(med)} [${fmt(p25)}-${fmt(p75)}]`)
}
const pooled = logStats(results.flatMap((r) => r.log))
console.log(`pooled collision-log (n=${results.reduce((sum, r) => sum + r.log.length, 0)}): ${formatLog(pooled)}`)
console.log(
  `metrics-json ${JSON.stringify({
    seeds: SEEDS,
    duration: SIM_SECONDS,
    perSeed: Object.fromEntries(metricKeys.map((key) => [key, perSeed.map((row) => row[key])])),
    pooled,
  })}`,
)
const growthRows = results.map(growthMetrics)
console.log(
  `growth-json ${JSON.stringify({
    keepBirthMass: STAR_GROWTH.keepBirthMass,
    protostarAge: STAR_GROWTH.protostarAge,
    compactAccretes: STAR_GROWTH.compactAccretes,
    rockyShare: STAR_GROWTH.rockyShare,
    seeds: SEEDS,
    duration: SIM_SECONDS,
    perSeed: Object.fromEntries(Object.keys(growthRows[0] ?? {}).map((key) => [key, growthRows.map((row) => row[key])])),
  })}`,
)
