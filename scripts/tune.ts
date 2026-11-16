import { ACCRETION, BANG, BLACK_HOLE, COOLING, COSMIC, DUST_CAP, EXPANSION, GAME_SIM, INFLOW, LIMITS, STAR_FORMATION } from '../src/config'
import type { Region } from '../src/engine/region'
import { dustCap, dustCount } from '../src/features/dustCap'
import { starLedger, type StarLedger } from '../src/features/starLedger'
import { Kind } from '../src/sim/bodies'
import { halos, type Halo } from '../src/sim/fof'
import { createGameRegion } from '../src/worker/simHost'

const env = process.env
const SEEDS = env.SEEDS !== undefined ? env.SEEDS.split(',').map((s) => Number(s.trim())) : [1, 2, 3]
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

override('STAR_HIT', ACCRETION, 'starHitScale')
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
override('INFLOW_TARGETS', INFLOW, 'targets')
override('HALO_DISTANCE', INFLOW, 'haloDistance')
override('BOUND_FACTOR', INFLOW, 'boundFactor')
override('SPIN_FACTOR', INFLOW, 'spinFactor')
override('EJECTA_FLOOR', DUST_CAP, 'ejectaSpeed')
override('EJECTA_ESCAPE', DUST_CAP, 'ejectaEscapeFactor')
override('BH_STICK', BLACK_HOLE, 'absorbStick')
override('BH_HIT', BLACK_HOLE, 'radiusScale')
override('HALO_DRAG', COOLING, 'haloDrag')
override('HALO_DRAG_MIN_DARK', COOLING, 'haloDragMinDark')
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
const HALO_MIN_MEMBERS = 20
const HALO_LINKING = 0.2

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

interface Snapshot {
  halos: Halo[]
  stars: number
  dust: number
  cap: number
  inflowMass: number
  bodies: number
  largestGalaxy: number
  starsInHalos: number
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
  dm: number
}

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
}

interface SeedResult {
  seed: number
  firstStar: number
  capMax: number
  births: number
  inBirths: number
  collisions: number
  inCollisions: number
  remnants: Map<string, number>
  snapshots: Map<number, Snapshot>
  end: Snapshot
  stepMs: number
  ledger: StarLedger
}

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

function galaxyStats(region: Region, found: Halo[]): { largest: number; inHalos: number } {
  const { bodies } = region
  const perHalo = found.map(() => 0)
  let stars = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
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

function inAnyHalo(found: Halo[], x: number, y: number): boolean {
  return found.some((h) => Math.hypot(x - h.cx, y - h.cy) < h.radius90)
}

function gasInHalos(region: Region, found: Halo[]): number {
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
  const totals: KindMass = { dust: 0, star: 0, bh: 0, dm: 0 }
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind === Kind.Dust) {
      totals.dust += bodies.mass[i]
    } else if (kind === Kind.Star) {
      totals.star += bodies.mass[i]
    } else if (kind === Kind.BlackHole) {
      totals.bh += bodies.mass[i]
    } else if (kind === Kind.DarkMatter) {
      totals.dm += bodies.mass[i]
    }
  }
  return totals
}

function holeStats(region: Region, found: Halo[]): HoleStats {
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

function snapshotOf(region: Region): Snapshot {
  const found = halos(region.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS)
  const galaxy = galaxyStats(region, found)
  const inflow = region.featureState.inflow as { inflowMass: number } | undefined
  const dmTotal = countKind(region, Kind.DarkMatter)
  const dmMembers = found.reduce((sum, h) => sum + h.members.length, 0)
  return {
    halos: found,
    stars: countKind(region, Kind.Star),
    dust: dustCount(region),
    cap: dustCap(region),
    inflowMass: inflow?.inflowMass ?? 0,
    bodies: region.bodies.count,
    largestGalaxy: galaxy.largest,
    starsInHalos: galaxy.inHalos,
    dmTotal,
    gasInHalos: gasInHalos(region, found),
    dmInHalos: dmTotal === 0 ? 0 : dmMembers / dmTotal,
    masses: massByKind(region),
    holes: holeStats(region, found),
  }
}

function expectedStars(r: SeedResult): number {
  const l = r.ledger
  return (r.snapshots.get(0)?.stars ?? 0) + r.births + l.remnantStars - l.starStarRemovals - l.blackHoleAbsorbed - l.otherRemovals
}

function initialMass(): number {
  return COSMIC.dmCount * COSMIC.dmMass + BANG.initialDust * COSMIC.gasMass
}

function massResidual(s: Snapshot): number {
  const total = s.masses.dust + s.masses.star + s.masses.bh + s.masses.dm
  return total - (initialMass() + s.inflowMass)
}

function nearestSnapshot(snapshots: Map<number, Snapshot>, t: number): Halo[] {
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

function runSeed(seed: number): SeedResult {
  const region = createGameRegion(seed, { disable: DISABLE })
  region.enqueue({ type: 'bang' })

  const totalSteps = Math.round(SIM_SECONDS / GAME_SIM.dt)
  const snapEvery = Math.round(SNAP_SECONDS / GAME_SIM.dt)
  const snapshots = new Map<number, Snapshot>([[0, snapshotOf(region)]])
  const births: Birth[] = []
  const collisions: Collision[] = []
  const remnants = new Map<string, number>()
  let firstStar = Infinity
  let capMax = Infinity
  let stepMs = 0

  for (let s = 1; s <= totalSteps; s++) {
    const started = performance.now()
    region.step()
    stepMs += performance.now() - started
    for (const event of region.events.drain()) {
      if (event.type === 'starBorn') {
        if (firstStar === Infinity) {
          firstStar = region.time
        }
        births.push({ t: event.time, x: event.x, y: event.y })
      }
      if (event.type === 'starCollision') {
        collisions.push({ t: event.time, x: event.x, y: event.y, remnantKind: event.remnantKind })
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
  }

  return {
    seed,
    firstStar,
    capMax,
    births: births.length,
    inBirths: countInHalos(snapshots, births),
    collisions: collisions.length,
    inCollisions: countInHalos(snapshots, collisions),
    remnants,
    snapshots,
    end: snapshotOf(region),
    stepMs: stepMs / totalSteps,
    ledger: { ...starLedger(region) },
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function formatTime(seconds: number): string {
  return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : 'none'
}

function formatFraction(value: number | undefined): string {
  return value === undefined || Number.isNaN(value) ? 'n/a' : value.toFixed(3)
}

function snapAt(r: SeedResult, t: number): Snapshot | undefined {
  return r.snapshots.get(t)
}

function largestShare(s: Snapshot | undefined): number {
  if (s === undefined || s.dmTotal === 0) {
    return NaN
  }
  const top = s.halos[0]
  return top === undefined ? 0 : top.members.length / s.dmTotal
}

function topCounts(s: Snapshot | undefined): string {
  return `[${(s?.halos.slice(0, 3) ?? []).map((h) => h.members.length).join(' ')}]`
}

function formatRemnants(map: Map<string, number>): string {
  return [...map.entries()].map(([k, v]) => `${k}:${v}`).join(' ') || 'none'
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
    `cosmic lambda[${COSMIC.minWavelength},${COSMIC.maxWavelength}] spectral ${COSMIC.spectralIndex} disp ${COSMIC.displacementRms} hubble ${COSMIC.hubbleFraction}`,
    `expansion lambda ${EXPANSION.lambda}`,
    `cap growth ${DUST_CAP.growth} ejecta floor ${DUST_CAP.ejectaSpeed} escape ${DUST_CAP.ejectaEscapeFactor}`,
    `starHitScale ${ACCRETION.starHitScale}`,
    `bh stick ${BLACK_HOLE.absorbStick} hit ${BLACK_HOLE.radiusScale}`,
    `star-formation minDark ${STAR_FORMATION.minDarkMass} darkRadius ${STAR_FORMATION.darkRadius}`,
    `cooling minDark ${COOLING.minDarkMass} haloDrag ${COOLING.haloDrag} ${COOLING.haloDragMode} minDark ${COOLING.haloDragMinDark}`,
    `inflow mode ${INFLOW.mode} speed ${INFLOW.speedMode} baseRate ${INFLOW.baseRate} targets ${INFLOW.targets} haloDistance ${INFLOW.haloDistance} bound ${INFLOW.boundFactor} spin ${INFLOW.spinFactor}`,
  ].join('  |  ')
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
    `other -${l.otherRemovals}`,
    `expected ${expected}`,
    `stars@${SIM_SECONDS} ${r.end.stars}`,
    `residual ${r.end.stars - expected}`,
    `bh-absorbed-mass ${l.blackHoleAbsorbedMass.toFixed(1)}`,
    `bh count ${h.count} mass ${h.mass.toFixed(1)} largest ${h.largest.toFixed(1)} largest-in-top-halo ${h.atLargestHalo ?? 'n/a'}`,
    `mass dust ${m.dust.toFixed(1)} star ${m.star.toFixed(1)} bh ${m.bh.toFixed(1)} dm ${m.dm.toFixed(1)} inflow ${r.end.inflowMass.toFixed(1)} residual ${massRes.toFixed(6)}`,
  ].join('  ')
}

const results: SeedResult[] = []
console.log(
  `tune: cosmic bang, ${SIM_SECONDS}s per seed, dt ${GAME_SIM.dt.toFixed(4)}, dark-matter ${COSMIC.dmCount}, seeds ${SEEDS.join(',')}, disable [${DISABLE.join(',')}]`,
)
console.log(`knobs: ${knobSummary()}`)
for (const seed of SEEDS) {
  const result = runSeed(seed)
  results.push(result)
  console.log(formatSeed(result))
  console.log(ledgerLine(result))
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
