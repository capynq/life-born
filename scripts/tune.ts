import { GAME_SIM, HALOS, LIMITS, PLANET_SYSTEMS, SMBH, STAR_GROWTH, STRIP, WORLD } from '../src/config'
import { dustCap } from '../src/features/dustCap'
import { scaledCosmic } from '../src/features/world'
import { capActive, capState } from '../src/features/blackHoleJets'
import { envelopeLedgerOf } from '../src/features/stellarEvolution'
import { stripReach } from '../src/features/planetSystems'
import { cloneLedger } from '../src/features/starLedger'
import { createGameRegion } from '../src/worker/simHost'
import { PassProbe, starsAt, survivalOf, type StarSample } from './survivalProbe'
import { env, GALAXY, SEEDS, SIM_SECONDS, DISABLE, TIME_FROM } from './tune/env'
import { SNAP_SECONDS, CHECK_SECONDS, TARGET, type Snapshot, type Birth, type Collision, type SeedResult } from './tune/types'
import { worldMetrics, type SystemsSample, systemsSample, type LedgerRecord, GROUP_SAMPLES, type GroupSample, starGroupSample, groupMetrics } from './tune/worldGroups'
import { type HaloSample, type PairTracker, type Momentum, momentumOf, haloSampleOf, trackPairs, finishPairs, haloMetrics } from './tune/pairs'
import { CHECKPOINT_SECONDS, starMasses, snapshotOf, expectedStars, massResidual, countInHalos, kindLabel } from './tune/snapshot'
import { galaxyDynamics, haloGasDensity, ledgerRecord, recordJson, traceLine } from './tune/records'
import { quantile, median } from './tune/stats'
import { formatTime, formatFraction, fmt, snapAt, largestShare, logStats, formatLog, formatSeed, knobSummary, envelopeLine, ledgerLine, collisionLine, capLines } from './tune/report'
import { seedMetrics, growthMetrics, impactLine } from './tune/metrics'
import { binaryTune, divergenceVsOff } from './tune/binary'

function runSeed(seed: number): SeedResult {
  const region = createGameRegion(seed, { disable: DISABLE, galaxy: GALAXY })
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

if (env.BINARIES === '1') {
  binaryTune()
  process.exit(0)
}

const results: SeedResult[] = []
console.log(
  `tune: cosmic bang, ${SIM_SECONDS}s per seed, dt ${GAME_SIM.dt.toFixed(4)}, dark-matter ${scaledCosmic().dmCount}, seeds ${SEEDS.join(',')}, disable [${DISABLE.join(',')}]`,
)
console.log(`knobs: ${knobSummary()}`)
console.log(`star-growth keepBirthMass ${STAR_GROWTH.keepBirthMass ? 'on' : 'off'} protostarAge ${STAR_GROWTH.protostarAge} compactAccretes ${STAR_GROWTH.compactAccretes ? 'on' : 'off'} rockyShare ${STAR_GROWTH.rockyShare}`)
console.log(`switches: halos ${HALOS.enabled ? 'on' : 'off'} smbh ${SMBH.enabled ? 'on' : 'off'} rule ${SMBH.fullRule} galaxy ${GALAXY}`)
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
