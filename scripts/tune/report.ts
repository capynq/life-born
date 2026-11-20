import { ACCRETION, BLACK_HOLE, COOLING, COSMIC, DUST_CAP, EXPANSION, FEEDBACK, GAME_SIM, INFLOW, LIMITS, PRESSURE, STAR_FORMATION, STELLAR } from '../../src/config'
import { scaledCosmic } from '../../src/features/world'
import { type EaterClass, type Source } from '../../src/features/blackHoleJets'
import { Kind } from '../../src/sim/bodies'
import { SIM_SECONDS, RES } from './env'
import { YOUNG_AGE, NEAR_HOLE, TARGET, type Snapshot, type Collision, type SeedResult } from './types'
import { deathCount, expectedStars, initialMass, massResidual } from './snapshot'
import { quantile, median } from './stats'

export function formatTime(seconds: number): string {
  return Number.isFinite(seconds) ? `${seconds.toFixed(2)}s` : 'none'
}

export function formatFraction(value: number | undefined): string {
  return value === undefined || Number.isNaN(value) ? 'n/a' : value.toFixed(3)
}

export function fmt(x: number): string {
  if (Number.isNaN(x)) {
    return 'n/a'
  }
  if (!Number.isFinite(x)) {
    return x > 0 ? 'never' : '-inf'
  }
  return Number.isInteger(x) ? String(x) : x.toFixed(3)
}

export function snapAt(r: SeedResult, t: number): Snapshot | undefined {
  return r.snapshots.get(t)
}

export function largestShare(s: Snapshot | undefined): number {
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

export function logStats(log: Collision[]): LogStats {
  const n = log.length
  return {
    young: n === 0 ? NaN : log.filter((c) => c.youngAge < YOUNG_AGE).length / n,
    nearBh: n === 0 ? NaN : log.filter((c) => c.holeDistance < NEAR_HOLE).length / n,
    mass: median(log.map((c) => c.mass)),
    speed: median(log.map((c) => c.speedRatio)),
    oldAge: median(log.map((c) => c.oldAge)),
  }
}

export function formatLog(s: LogStats): string {
  return `young<${YOUNG_AGE}s ${formatFraction(s.young)} nearBH<${NEAR_HOLE} ${formatFraction(s.nearBh)} mass-med ${fmt(s.mass)} speed/esc-med ${formatFraction(s.speed)} old-age-med ${fmt(s.oldAge)}`
}
export function formatSeed(r: SeedResult): string {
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

export function knobSummary(): string {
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

export function envelopeLine(r: SeedResult): string {
  const e = r.envelope
  return `seed ${r.seed} envelope deaths ${e.deaths} zero-headroom ${e.zeroHeadroom} emitted ${e.emitted.toFixed(1)} deposited ${e.deposited.toFixed(1)} kept-on-remnant ${e.kept.toFixed(1)}`
}

export function ledgerLine(r: SeedResult): string {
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

export function collisionLine(r: SeedResult): string {
  const starMass = r.endStarMasses
  return [
    `seed ${r.seed} collision-log`,
    formatLog(logStats(r.log)),
    `star-mass min ${fmt(Math.min(...starMass))} p50 ${fmt(quantile(starMass, 0.5))} p90 ${fmt(quantile(starMass, 0.9))} max ${fmt(Math.max(...starMass))}`,
    `bh-formations ${r.log.filter((c) => c.remnantKind === Kind.BlackHole).length}`,
  ].join('  ')
}

export function capLines(r: SeedResult): string[] {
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
