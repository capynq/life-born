import { type EaterClass, type Source } from '../../src/features/blackHoleJets'
import { Kind } from '../../src/sim/bodies'
import { SIM_SECONDS } from './env'
import { type Snapshot, type SeedResult } from './types'
import { type GroupSample, largestGroupOf, cohortOf, groupMetrics } from './worldGroups'
import { haloMetrics } from './pairs'
import { CHECKPOINT_SECONDS, deathCount } from './snapshot'
import { quantile, median } from './stats'
import { fmt, snapAt, logStats } from './report'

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

export function seedMetrics(r: SeedResult): Record<string, number> {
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

export function growthMetrics(r: SeedResult): Record<string, number> {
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

export function impactLine(r: SeedResult): string {
  const feed = r.ledger.impactFeed
  return `impact-feed seed ${r.seed} comet ${feed.comet.count}/${fmt(feed.comet.mass)} planet ${feed.planet.count}/${fmt(feed.planet.mass)} rocky-dust ${feed.rockyDust.count}/${fmt(feed.rockyDust.mass)}`
}
