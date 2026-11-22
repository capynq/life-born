import type { Region } from '../../src/engine/region'
import { birthMassQuantile, type BirthMassHist } from '../../src/features/birthMasses'
import { birthMassHistOf, cloneLedger } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { halfMassRadius, spinOf } from '../discSpin'
import { type Clump, type SeedResult } from './types'
import { type Quantiles, type LedgerRecord } from './worldGroups'
import { countKind, massByKind, starMasses } from './snapshot'
import { quantile, median } from './stats'

export interface Dynamics {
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

export function galaxyDynamics(region: Region, found: Clump[]): Dynamics {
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

export function haloGasDensity(region: Region, found: Clump[]): number {
  const usable = found.filter((h) => h.radius90 > 0)
  return median(usable.map((h) => membersInside(region, h, Kind.Dust).reduce((sum, i) => sum + region.bodies.mass[i], 0) / (Math.PI * h.radius90 * h.radius90)))
}

export function ledgerRecord(region: Region, starBorn: number, initialHoleMass: number): LedgerRecord {
  return {
    t: region.time,
    starBorn,
    living: starMasses(region),
    holeMass: massByKind(region).bh,
    holes: countKind(region, Kind.BlackHole),
    initialHoleMass,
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

function histQuantiles(hist: BirthMassHist): Quantiles {
  return { n: hist.n, p10: birthMassQuantile(hist, 0.1), p50: birthMassQuantile(hist, 0.5), p90: birthMassQuantile(hist, 0.9), max: hist.n === 0 ? NaN : hist.max }
}

export function recordJson(r: SeedResult, record: LedgerRecord): Record<string, unknown> {
  const l = record.ledger
  const swallowed = l.blackHoleAbsorbedMass + l.holeSwallowedDustMass + l.holeSwallowedOtherMass
  const pathSum = l.births.pairs + l.births.accretion + l.births.sweep + l.births.grid + l.births.jeans + l.births.remnant
  return {
    seed: r.seed,
    t: record.t,
    starBornEvents: record.starBorn,
    births: { ...l.births, total: pathSum },
    birthMass: histQuantiles(birthMassHistOf(l)),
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
      residual: record.holeMass - (record.initialHoleMass + l.holeFormedMass + l.stellarHoleMass + swallowed - l.holeOutflowMass ),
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

export function traceLine(r: SeedResult): string {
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
