import { ACCRETION, BLACK_HOLE, GAME_SIM } from '../../src/config'
import type { Region } from '../../src/engine/region'
import type { Snapshot } from '../../src/engine/snapshot'
import { Rng } from '../../src/sim/rng'
import { createGameRegion } from '../../src/worker/simHost'
import { POST_SECONDS, WALL_CAP_SECONDS, CORE_FRACTION, PROBE_PAIRS, PROBE_SEED, FIDELITY_STEPS, SELF_CONSISTENT, type VariantSpec } from './config'
import { type Candidate, type Tally, type Sample, type VariantRun, type MassAt, type Centre } from './types'
import { advance, checkpointTimes, enclosedProfile, enclosedMass, probeEnclosedFraction, circularSpeed, fieldEnclosed, absorbHaloIntoField, smoothHalo, meanVelocityWithin, haloVelocity, indicesOf, refreshCentre } from './field'
import { PROBE_SOLVER_MASS, grainField, probeSelfField, hostStats, pruneByRules, addProbes, setCircularSpeeds, setToomreVelocities, launchBalance } from './seeding'
import { measure, instrumentLosses } from './measure'

function withCollisionSettings<T>(spec: VariantSpec, run: () => T): T {
  const saved = { starHitScale: ACCRETION.starHitScale, starStick: ACCRETION.starStick, absorbStick: BLACK_HOLE.absorbStick, starAbsorbStick: BLACK_HOLE.starAbsorbStick, dustDust: ACCRETION.dustDust }
  Object.assign(ACCRETION, { dustDust: spec.dustDust })
  if (spec.collisions === 'off') {
    Object.assign(ACCRETION, { starHitScale: 0, starStick: 0 })
    Object.assign(BLACK_HOLE, { absorbStick: 0, starAbsorbStick: 0 })
  } else {
    Object.assign(ACCRETION, { starHitScale: spec.hitScale, starStick: spec.stickZero ? 0 : saved.starStick })
  }
  try {
    return run()
  } finally {
    Object.assign(ACCRETION, { starHitScale: saved.starHitScale, starStick: saved.starStick, dustDust: saved.dustDust })
    Object.assign(BLACK_HOLE, { absorbStick: saved.absorbStick, starAbsorbStick: saved.starAbsorbStick })
  }
}

function simulateVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate): VariantRun {
  const started = performance.now()
  const region = createGameRegion(seed, spec.inflow ? {} : { disable: ['inflow'] })
  region.restore(snapshot)
  const { halo, cx, cy, hole } = candidate
  const r90 = halo.radius90
  const rd = spec.discScale * r90
  const grainMembers =
    spec.grain === null
      ? null
      : indicesOf(region.bodies, halo.members).map((i) => ({ x: region.bodies.x[i], y: region.bodies.y[i], m: region.bodies.mass[i] }))
  const hv = grainMembers !== null ? { vx: 0, vy: 0 } : haloVelocity(region.bodies, halo)
  const core = meanVelocityWithin(region.bodies, cx, cy, CORE_FRACTION * r90)
  const table = spec.smooth || grainMembers !== null ? absorbHaloIntoField(region, halo, cx, cy) : null
  const pruned = pruneByRules(region, spec.rules, halo, cx, cy, r90)
  const tally: Tally = { ssProbePair: 0, ssProbeOther: 0, blackHole: 0, other: 0, discAll: 0, discProbe: 0 }
  const probeIds = new Set<number>()
  instrumentLosses(region, probeIds, tally)

  const profile = enclosedProfile(region.bodies, cx, cy)
  const probeMass = 2 * PROBE_PAIRS * spec.mass
  const massAt: MassAt = (r) => enclosedMass(profile, r) + (table === null ? 0 : fieldEnclosed(table, r)) + probeMass * probeEnclosedFraction(r / rd)
  const vcRd = circularSpeed(massAt, rd)
  const coreOffset = Math.hypot(core.vx - hv.vx, core.vy - hv.vy) / vcRd
  const fieldMass = massAt(rd)

  const centre: Centre = { x: cx, y: cy, vx: hv.vx, vy: hv.vy }
  if (grainMembers !== null && spec.grain !== null) {
    region.forces.push(grainField(grainMembers, spec.grain))
  } else if (table !== null) {
    const { field, system } = smoothHalo(table, centre)
    region.forces.push(field)
    region.scheduler.add(system)
  }
  const ids = addProbes(region, halo, rd, { cx, cy }, massAt, hv, spec.mass, new Rng(PROBE_SEED))
  for (const id of ids) {
    probeIds.add(id)
  }
  if (spec.probeSoft !== null) {
    region.forces.push(probeSelfField(ids, spec.mass, spec.probeSoft))
    for (const id of ids) {
      region.bodies.mass[region.bodies.indexOf(id)] = PROBE_SOLVER_MASS
    }
  }
  refreshCentre(region.bodies, halo, centre, table !== null)
  region.computeAccelerations()
  if (spec.launch === 'toomre') {
    setToomreVelocities(region, ids, hv, cx, cy, massAt, rd, probeMass)
  } else if (SELF_CONSISTENT) {
    setCircularSpeeds(region, ids, cx, cy, massAt)
  }
  const launchRatio = launchBalance(region, ids, cx, cy, massAt)
  const rows: Sample[] = [{ ...measure(region, ids, massAt, 0, tally, centre, r90, rd, vcRd), ...hostStats(region.bodies, halo, cx, cy) }]
  let at = 0
  let truncatedAt: number | null = null
  for (const t of checkpointTimes(POST_SECONDS).slice(1)) {
    if (performance.now() - started > WALL_CAP_SECONDS * 1000) {
      truncatedAt = at
      break
    }
    const steps = Math.round((t - at) / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      region.step()
    }
    at = t
    refreshCentre(region.bodies, halo, centre, table !== null)
    rows.push({ ...measure(region, ids, massAt, t, tally, centre, r90, rd, vcRd), ...hostStats(region.bodies, halo, cx, cy) })
  }
  return {
    seed,
    name: spec.name,
    available: true,
    members: halo.members.length,
    r90,
    hole,
    holeDist: candidate.holeDist,
    rd,
    vcRd,
    period: (2 * Math.PI * rd) / vcRd,
    coreOffset,
    probes: ids.length,
    pruned,
    probeMass,
    fieldMass,
    launchRatio,
    wall: (performance.now() - started) / 1000,
    truncatedAt,
    rows,
  }
}

export function runVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate | undefined): VariantRun {
  if (candidate === undefined) {
    return {
      seed,
      name: spec.name,
      available: false,
      members: 0,
      r90: NaN,
      hole: null,
      holeDist: NaN,
      rd: NaN,
      vcRd: NaN,
      period: NaN,
      coreOffset: NaN,
      probes: 0,
      pruned: 0,
      probeMass: 0,
      fieldMass: NaN,
      launchRatio: NaN,
      wall: 0,
      truncatedAt: null,
      rows: [],
    }
  }
  return withCollisionSettings(spec, () => simulateVariant(seed, snapshot, spec, candidate))
}

export function fidelityCheck(region: Region, seed: number, snapshot: Snapshot): string {
  const copy = createGameRegion(seed)
  copy.restore(snapshot)
  advance(region, FIDELITY_STEPS / 30)
  advance(copy, FIDELITY_STEPS / 30)
  const sum = (r: Region): number => {
    let total = 0
    for (let i = 0; i < r.bodies.count; i++) {
      total += r.bodies.x[i] + r.bodies.y[i] * 1.0001 + r.bodies.vx[i] * 0.7 + r.bodies.vy[i] * 0.3
    }
    return total
  }
  const diff = Math.abs(sum(region) - sum(copy))
  return `restore fidelity after ${FIDELITY_STEPS} steps: |checksum diff| ${diff.toExponential(3)} (${diff === 0 ? 'identical' : 'DIFFERS'})`
}
