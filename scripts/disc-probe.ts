import { appendFileSync, readFileSync } from 'node:fs'
import { ACCRETION, BLACK_HOLE, EXPANSION, GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import type { Snapshot } from '../src/engine/snapshot'
import type { ForceField, System } from '../src/engine/systems'
import { AutoGravity, TREE_THRESHOLD } from '../src/sim/autoGravity'
import { type Bodies, Kind, radiusFor } from '../src/sim/bodies'
import { halos, type Halo } from '../src/sim/fof'
import { Rng } from '../src/sim/rng'
import { starLedger } from '../src/features/starLedger'
import { createGameRegion } from '../src/worker/simHost'
import { centreOf, halfMassRadius } from './discSpin'

const env = process.env

function parseSeeds(raw: string | undefined): number[] {
  if (raw === undefined) {
    return [1, 2, 3, 4]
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

function numberEnv(name: string, fallback: number): number {
  const raw = env[name]
  if (raw === undefined || raw.trim() === '') {
    return fallback
  }
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number, got ${raw}`)
  }
  return value
}

const SEEDS = parseSeeds(env.SEEDS)
const PRE_SECONDS = numberEnv('PRE', 300)
const POST_SECONDS = numberEnv('POST', 300)
const WALL_CAP_SECONDS = numberEnv('WALL', 1500)
const OUT = env.OUT
const MERGE = env.MERGE

const FINE_STEP_SECONDS = 2
const FINE_UNTIL_SECONDS = 30
const COARSE_STEP_SECONDS = 30
const HALO_LINKING = 0.2
const HALO_MIN_MEMBERS = 20
const SHRINK = 0.7
const CORE_FRACTION = 0.2
const DISC_SCALE = 0.2
const PROBE_PAIRS = 25
const LIGHT_PROBE_MASS = 0.5
const DISPERSION = 0.05
const PROBE_SEED = 7919
const THRESHOLDS = [5, 3, 1.5]
const SUMMARY_TIMES = [120, 300]
const FIDELITY_STEPS = 100
const SOFTENING = GAME_SIM.softening
const FIELD_BINS = 64
const PROBE_MASS = 3
const SELF_CONSISTENT = env.LAUNCH !== 'analytic'
const NON_DM_KINDS: number[] = [Kind.Dust, Kind.Star, Kind.BlackHole, Kind.Planet, Kind.Comet]

interface VariantSpec {
  name: string
  mass: number
  pick: 'main' | 'bhFree'
  smooth: boolean
  frozen: boolean
  theta: number | null
  collisions: 'off' | 'on'
  hitScale: number
  prune: number[]
  pruneReach: number
  inflow: boolean
}

function variant(name: string, overrides: Partial<VariantSpec> = {}): VariantSpec {
  return {
    name,
    mass: PROBE_MASS,
    pick: 'main',
    smooth: false,
    frozen: false,
    theta: null,
    collisions: 'on',
    hitScale: ACCRETION.starHitScale,
    prune: [],
    pruneReach: 2,
    inflow: true,
    ...overrides,
  }
}

function withoutKind(kind: number): number[] {
  return NON_DM_KINDS.filter((k) => k !== kind)
}

const VARIANTS: VariantSpec[] = [
  variant('main'),
  variant('SMOOTH', { smooth: true }),
  variant('FROZEN', { frozen: true }),
  variant('THETA', { theta: 0.6 }),
  variant('NOCOLLIDE', { collisions: 'off' }),
  variant('SMOOTH+NOCOLLIDE', { smooth: true, collisions: 'off' }),
  variant('B', { pick: 'bhFree' }),
  variant('C', { mass: LIGHT_PROBE_MASS }),
  variant('CLEAN', { smooth: true, collisions: 'off', prune: NON_DM_KINDS }),
  variant('L1', { smooth: true, collisions: 'off', prune: withoutKind(Kind.Dust) }),
  variant('L2', { smooth: true, collisions: 'off', prune: withoutKind(Kind.Star) }),
  variant('L3', { smooth: true, collisions: 'off', prune: withoutKind(Kind.BlackHole) }),
  variant('L4', { collisions: 'off', prune: NON_DM_KINDS }),
  variant('L5', { collisions: 'off' }),
  variant('L6-0.03', { hitScale: 0.03 }),
  variant('L6-0.01', { hitScale: 0.01 }),
  variant('L6-0.003', { hitScale: 0.003 }),
  variant('CLEAN-m0.5', { smooth: true, collisions: 'off', prune: NON_DM_KINDS, mass: 0.5 }),
  variant('CLEAN-m0.05', { smooth: true, collisions: 'off', prune: NON_DM_KINDS, mass: 0.05 }),
  variant('CLEAN-m0.005', { smooth: true, collisions: 'off', prune: NON_DM_KINDS, mass: 0.005 }),
  variant('ISO', { smooth: true, collisions: 'off', prune: [...NON_DM_KINDS, Kind.DarkMatter], pruneReach: Infinity }),
  variant('ISO-noinflow', { smooth: true, collisions: 'off', prune: [...NON_DM_KINDS, Kind.DarkMatter], pruneReach: Infinity, inflow: false }),
  variant('CLEAN-noinflow', { smooth: true, collisions: 'off', prune: NON_DM_KINDS, inflow: false }),
  variant('ISO-m0.005', { smooth: true, collisions: 'off', prune: [...NON_DM_KINDS, Kind.DarkMatter], pruneReach: Infinity, mass: 0.005 }),
  variant('ISO-noinflow-m0.005', { smooth: true, collisions: 'off', prune: [...NON_DM_KINDS, Kind.DarkMatter], pruneReach: Infinity, mass: 0.005, inflow: false }),
  variant('CLEAN-noinflow-m0.005', { smooth: true, collisions: 'off', prune: NON_DM_KINDS, mass: 0.005, inflow: false }),
]

const DEFAULT_ACTIVE = ['CLEAN', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6-0.03', 'L6-0.01', 'L6-0.003']

function selectVariants(raw: string | undefined): VariantSpec[] {
  const names = raw === undefined || raw.trim() === '' ? DEFAULT_ACTIVE : raw.split(',').map((name) => name.trim())
  return names.map((name) => {
    const spec = VARIANTS.find((v) => v.name === name)
    if (spec === undefined) {
      throw new Error(`unknown variant ${name}`)
    }
    return spec
  })
}

const ACTIVE = selectVariants(env.VARIANTS)

interface Candidate {
  halo: Halo
  cx: number
  cy: number
  hole: number | null
}

interface Tally {
  ssProbePair: number
  ssProbeOther: number
  blackHole: number
  other: number
  discAll: number
  discProbe: number
}

interface Kin {
  vr: number
  vrRms: number
  vt: number
  vtRes: number
  sigma: number
  vOverSigma: number
}

interface Sample {
  t: number
  survivors: number
  rHalf: number
  inR90: number
  offset: number
  dvRel: number
  a: Kin
  b: Kin
  losses: Tally
}

interface VariantRun {
  seed: number
  name: string
  available: boolean
  members: number
  r90: number
  hole: number | null
  rd: number
  vcRd: number
  period: number
  coreOffset: number
  probes: number
  pruned: number
  probeMass: number
  fieldMass: number
  launchRatio: number
  wall: number
  truncatedAt: number | null
  rows: Sample[]
}

interface Profile {
  radii: Float64Array
  cumulative: Float64Array
}

type MassAt = (r: number) => number

interface FieldTable {
  reach: number
  enclosed: Float64Array
  total: number
}

interface Centre {
  x: number
  y: number
  vx: number
  vy: number
}

function advance(region: Region, seconds: number): void {
  const steps = Math.round(seconds / GAME_SIM.dt)
  for (let s = 0; s < steps; s++) {
    region.step()
  }
}

function checkpointTimes(post: number): number[] {
  const times = [0]
  for (let t = FINE_STEP_SECONDS; t <= Math.min(FINE_UNTIL_SECONDS, post); t += FINE_STEP_SECONDS) {
    times.push(t)
  }
  for (let t = FINE_UNTIL_SECONDS + COARSE_STEP_SECONDS; t <= post; t += COARSE_STEP_SECONDS) {
    times.push(t)
  }
  return times
}

function robustCentre(bodies: Bodies, halo: Halo): { cx: number; cy: number } {
  let cx = halo.cx
  let cy = halo.cy
  let radius = halo.radius90
  const floor = CORE_FRACTION * halo.radius90
  do {
    let total = 0
    let sx = 0
    let sy = 0
    for (let i = 0; i < bodies.count; i++) {
      if (Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < radius) {
        const m = bodies.mass[i]
        total += m
        sx += m * bodies.x[i]
        sy += m * bodies.y[i]
      }
    }
    if (total > 0) {
      cx = sx / total
      cy = sy / total
    }
    radius *= SHRINK
  } while (radius >= floor)
  return { cx, cy }
}

function candidateOf(bodies: Bodies, halo: Halo): Candidate {
  const { cx, cy } = robustCentre(bodies, halo)
  let hole: number | null = null
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < halo.radius90) {
      hole = Math.max(hole ?? 0, bodies.mass[i])
    }
  }
  return { halo, cx, cy, hole }
}

function enclosedProfile(bodies: Bodies, cx: number, cy: number): Profile {
  const n = bodies.count
  const dist = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    dist[i] = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => dist[a] - dist[b])
  const radii = new Float64Array(n)
  const cumulative = new Float64Array(n)
  let acc = 0
  order.forEach((i, k) => {
    acc += bodies.mass[i]
    radii[k] = dist[i]
    cumulative[k] = acc
  })
  return { radii, cumulative }
}

function enclosedMass(profile: Profile, r: number): number {
  let lo = 0
  let hi = profile.radii.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (profile.radii[mid] < r) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo === 0 ? 0 : profile.cumulative[lo - 1]
}

function circularSpeed(massAt: MassAt, r: number): number {
  const r2 = r * r
  return Math.sqrt((GAME_SIM.G * massAt(r) * r2) / Math.pow(r2 + SOFTENING * SOFTENING, 1.5))
}

function tabulateField(bodies: Bodies, members: number[], cx: number, cy: number): FieldTable {
  const entries: { r: number; m: number }[] = []
  for (const id of members) {
    const i = bodies.indexOf(id)
    if (i >= 0) {
      entries.push({ r: Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy), m: bodies.mass[i] })
    }
  }
  entries.sort((a, b) => a.r - b.r)
  const reach = entries.length > 0 ? entries[entries.length - 1].r : 0
  const enclosed = new Float64Array(FIELD_BINS + 1)
  let p = 0
  let acc = 0
  for (let k = 0; k <= FIELD_BINS; k++) {
    const edge = (k * reach) / FIELD_BINS
    while (p < entries.length && entries[p].r <= edge) {
      acc += entries[p].m
      p++
    }
    enclosed[k] = acc
  }
  return { reach, enclosed, total: acc }
}

function fieldEnclosed(table: FieldTable, r: number): number {
  if (r >= table.reach) {
    return table.total
  }
  const x = (r / table.reach) * FIELD_BINS
  const k = Math.floor(x)
  return table.enclosed[k] + (table.enclosed[k + 1] - table.enclosed[k]) * (x - k)
}

function absorbHaloIntoField(region: Region, halo: Halo, cx: number, cy: number): FieldTable {
  const table = tabulateField(region.bodies, halo.members, cx, cy)
  for (const id of halo.members) {
    const i = region.bodies.indexOf(id)
    if (i >= 0) {
      region.removeBody(i)
    }
  }
  return table
}

function smoothHalo(table: FieldTable, centre: Centre): { field: ForceField; system: System } {
  const field: ForceField = {
    id: 'probe.smoothHalo',
    apply(region: Region): void {
      const { bodies, config } = region
      const eps2 = config.softening * config.softening
      for (let i = 0; i < bodies.count; i++) {
        const dx = bodies.x[i] - centre.x
        const dy = bodies.y[i] - centre.y
        const r2 = dx * dx + dy * dy
        const f = (config.G * fieldEnclosed(table, Math.sqrt(r2))) / Math.pow(r2 + eps2, 1.5)
        bodies.ax[i] -= f * dx
        bodies.ay[i] -= f * dy
      }
    },
  }
  const system: System = {
    id: 'probe.smoothCentre',
    phase: 'post',
    order: 1000,
    update(region: Region, dt: number): void {
      const { bodies, config } = region
      const eps2 = config.softening * config.softening
      let ax = 0
      let ay = 0
      for (let i = 0; i < bodies.count; i++) {
        const dx = bodies.x[i] - centre.x
        const dy = bodies.y[i] - centre.y
        const f = (config.G * bodies.mass[i]) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
        ax += f * dx
        ay += f * dy
      }
      const external = expansionAccelerationAt(centre.x, centre.y)
      centre.vx += (ax + external.ax) * dt
      centre.vy += (ay + external.ay) * dt
      centre.x += centre.vx * dt
      centre.y += centre.vy * dt
    },
  }
  return { field, system }
}

function expansionAccelerationAt(x: number, y: number): { ax: number; ay: number } {
  let ax = EXPANSION.lambda * x
  let ay = EXPANSION.lambda * y
  const r = Math.hypot(x, y)
  if (r > EXPANSION.boundaryRadius) {
    const f = (-EXPANSION.boundaryStiffness * (r - EXPANSION.boundaryRadius)) / r
    ax += f * x
    ay += f * y
  }
  return { ax, ay }
}

function frozenHalo(memberIds: number[]): ForceField {
  return {
    id: 'probe.frozenHalo',
    apply(region: Region): void {
      const { bodies } = region
      for (const id of memberIds) {
        const i = bodies.indexOf(id)
        if (i < 0) {
          continue
        }
        bodies.vx[i] = 0
        bodies.vy[i] = 0
        bodies.ax[i] = 0
        bodies.ay[i] = 0
      }
    },
  }
}

function meanVelocityWithin(bodies: Bodies, cx: number, cy: number, radius: number): { vx: number; vy: number } {
  let total = 0
  let vx = 0
  let vy = 0
  for (let i = 0; i < bodies.count; i++) {
    if (Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < radius) {
      const m = bodies.mass[i]
      total += m
      vx += m * bodies.vx[i]
      vy += m * bodies.vy[i]
    }
  }
  return total > 0 ? { vx: vx / total, vy: vy / total } : { vx: 0, vy: 0 }
}

function haloVelocity(bodies: Bodies, halo: Halo): { vx: number; vy: number } {
  let total = 0
  let vx = 0
  let vy = 0
  for (const id of halo.members) {
    const i = bodies.indexOf(id)
    if (i < 0) {
      continue
    }
    const m = bodies.mass[i]
    total += m
    vx += m * bodies.vx[i]
    vy += m * bodies.vy[i]
  }
  return total > 0 ? { vx: vx / total, vy: vy / total } : { vx: 0, vy: 0 }
}

function indicesOf(bodies: Bodies, ids: Iterable<number>): number[] {
  const out: number[] = []
  for (const id of ids) {
    const i = bodies.indexOf(id)
    if (i >= 0) {
      out.push(i)
    }
  }
  return out
}

function refreshCentre(bodies: Bodies, halo: Halo, centre: Centre, smooth: boolean): void {
  if (smooth) {
    return
  }
  const c = centreOf(bodies, indicesOf(bodies, halo.members))
  if (c.total > 0) {
    centre.x = c.cx
    centre.y = c.cy
    centre.vx = c.mvx
    centre.vy = c.mvy
  }
}

function pruneWithin(region: Region, kinds: number[], cx: number, cy: number, radius: number): number {
  const { bodies } = region
  const doomed: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (kinds.includes(bodies.kind[i]) && Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy) < radius) {
      doomed.push(bodies.id[i])
    }
  }
  for (const id of doomed) {
    region.removeBody(bodies.indexOf(id))
  }
  return doomed.length
}

function addProbes(
  region: Region,
  halo: Halo,
  centre: { cx: number; cy: number },
  massAt: MassAt,
  hv: { vx: number; vy: number },
  mass: number,
  rng: Rng,
): number[] {
  const rd = DISC_SCALE * halo.radius90
  const rMax = 2 * halo.radius90
  const radius = radiusFor(Kind.Star, mass)
  const ids: number[] = []
  for (let p = 0; p < PROBE_PAIRS; p++) {
    const u1 = Math.max(rng.next(), 1e-12)
    const u2 = Math.max(rng.next(), 1e-12)
    const r = Math.min(rMax, Math.max(SOFTENING, -rd * Math.log(u1 * u2)))
    const theta = 2 * Math.PI * rng.next()
    const vc = circularSpeed(massAt, r)
    for (const offset of [0, Math.PI]) {
      const a = theta + offset
      const c = Math.cos(a)
      const s = Math.sin(a)
      const vx = hv.vx - s * vc + DISPERSION * vc * rng.gaussian()
      const vy = hv.vy + c * vc + DISPERSION * vc * rng.gaussian()
      ids.push(
        region.addBody({
          kind: Kind.Star,
          x: centre.cx + r * c,
          y: centre.cy + r * s,
          vx,
          vy,
          mass,
          radius,
        }),
      )
    }
  }
  return ids
}

function setCircularSpeeds(region: Region, ids: number[], cx: number, cy: number, massAt: MassAt): void {
  const { bodies } = region
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const ux = -ry / r
    const uy = rx / r
    const aIn = -(bodies.ax[i] * rx + bodies.ay[i] * ry) / r
    const delta = Math.sqrt(Math.max(0, r * aIn)) - circularSpeed(massAt, r)
    bodies.vx[i] += delta * ux
    bodies.vy[i] += delta * uy
  }
}

function launchBalance(region: Region, ids: number[], cx: number, cy: number, massAt: MassAt): number {
  const { bodies } = region
  const ratios: number[] = []
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const aIn = -(bodies.ax[i] * rx + bodies.ay[i] * ry) / r
    ratios.push(aIn / ((circularSpeed(massAt, r) ** 2) / r))
  }
  return median(ratios)
}

function median(values: number[]): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b)
  if (v.length === 0) {
    return NaN
  }
  const mid = v.length >> 1
  return v.length % 2 === 1 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

function probeDisc(bodies: Bodies, ids: Iterable<number>): { cx: number; cy: number; r90: number } | null {
  const alive = indicesOf(bodies, ids).filter((i) => bodies.kind[i] === Kind.Star)
  if (alive.length === 0) {
    return null
  }
  const { cx, cy } = centreOf(bodies, alive)
  const dist = alive.map((i) => Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)).sort((a, b) => a - b)
  return { cx, cy, r90: dist[Math.min(dist.length - 1, Math.ceil(0.9 * dist.length) - 1)] }
}

function lossTotal(tally: Tally): number {
  return 2 * tally.ssProbePair + tally.ssProbeOther + tally.blackHole + tally.other
}

function sq(x: number): number {
  return x * x
}

function kinematics(bodies: Bodies, alive: number[], frame: Centre, massAt: MassAt): Kin {
  let weight = 0
  let meanVr = 0
  let rmsVr = 0
  let meanVtOverVc = 0
  let rmsVtRes = 0
  let meanVt = 0
  let resSq = 0
  for (const i of alive) {
    const rx = bodies.x[i] - frame.x
    const ry = bodies.y[i] - frame.y
    const r = Math.hypot(rx, ry)
    if (r === 0) {
      continue
    }
    const m = bodies.mass[i]
    const dvx = bodies.vx[i] - frame.vx
    const dvy = bodies.vy[i] - frame.vy
    const ux = -ry / r
    const uy = rx / r
    const vr = (dvx * rx + dvy * ry) / r
    const vt = dvx * ux + dvy * uy
    const vc = circularSpeed(massAt, r)
    const ex = dvx - vc * ux
    const ey = dvy - vc * uy
    weight += m
    meanVr += m * (vr / vc)
    rmsVr += m * sq(vr / vc)
    meanVtOverVc += m * (vt / vc)
    rmsVtRes += m * sq((vt - vc) / vc)
    meanVt += m * vt
    resSq += m * (ex * ex + ey * ey)
  }
  if (weight <= 0) {
    return { vr: NaN, vrRms: NaN, vt: NaN, vtRes: NaN, sigma: NaN, vOverSigma: NaN }
  }
  const sigma = Math.sqrt(resSq / weight)
  return {
    vr: meanVr / weight,
    vrRms: Math.sqrt(rmsVr / weight),
    vt: meanVtOverVc / weight,
    vtRes: Math.sqrt(rmsVtRes / weight),
    sigma,
    vOverSigma: sigma > 0 ? Math.abs(meanVt / weight) / sigma : NaN,
  }
}

function measure(
  region: Region,
  ids: number[],
  massAt: MassAt,
  t: number,
  tally: Tally,
  centre: Centre,
  r90: number,
  rd: number,
  vcRd: number,
): Sample {
  const { bodies } = region
  const alive = indicesOf(bodies, ids).filter((i) => bodies.kind[i] === Kind.Star)
  const probeCentre = centreOf(bodies, alive)
  const frameB: Centre = { x: probeCentre.cx, y: probeCentre.cy, vx: probeCentre.mvx, vy: probeCentre.mvy }
  const inside = alive.filter((i) => Math.hypot(bodies.x[i] - centre.x, bodies.y[i] - centre.y) < r90).length
  return {
    t,
    survivors: alive.length,
    rHalf: halfMassRadius(bodies, alive),
    inR90: alive.length === 0 ? NaN : inside / alive.length,
    offset: Math.hypot(frameB.x - centre.x, frameB.y - centre.y) / rd,
    dvRel: Math.hypot(frameB.vx - centre.vx, frameB.vy - centre.vy) / vcRd,
    a: kinematics(bodies, alive, centre, massAt),
    b: kinematics(bodies, alive, frameB, massAt),
    losses: { ...tally },
  }
}

function instrumentLosses(region: Region, probeIds: Set<number>, tally: Tally): void {
  const ledger = starLedger(region)
  const pending: boolean[] = []
  let seenBlackHole = ledger.blackHoleAbsorbed
  let seenOther = ledger.otherRemovals
  const removeBody = region.removeBody.bind(region)
  region.removeBody = (index: number): void => {
    const { bodies } = region
    if (bodies.kind[index] === Kind.Star) {
      const probe = probeIds.has(bodies.id[index])
      if (ledger.blackHoleAbsorbed > seenBlackHole) {
        seenBlackHole = ledger.blackHoleAbsorbed
        if (probe) {
          tally.blackHole++
        }
      } else if (ledger.otherRemovals > seenOther) {
        seenOther = ledger.otherRemovals
        if (probe) {
          tally.other++
        }
      } else {
        pending.push(probe)
      }
    }
    removeBody(index)
  }
  region.events.on('starCollision', (event) => {
    const pair = pending.splice(0)
    const probes = pair.filter((p) => p).length
    if (pair.length === 2) {
      if (probes === 2) {
        tally.ssProbePair++
      } else if (probes === 1) {
        tally.ssProbeOther++
      }
    }
    const disc = probeDisc(region.bodies, probeIds)
    if (disc !== null && Math.hypot(event.x - disc.cx, event.y - disc.cy) <= disc.r90) {
      tally.discAll++
      if (probes > 0) {
        tally.discProbe++
      }
    }
  })
}

function withCollisionSettings<T>(spec: VariantSpec, run: () => T): T {
  const saved = { starHitScale: ACCRETION.starHitScale, starStick: ACCRETION.starStick, absorbStick: BLACK_HOLE.absorbStick }
  if (spec.collisions === 'off') {
    Object.assign(ACCRETION, { starHitScale: 0, starStick: 0 })
    Object.assign(BLACK_HOLE, { absorbStick: 0 })
  } else {
    Object.assign(ACCRETION, { starHitScale: spec.hitScale })
  }
  try {
    return run()
  } finally {
    Object.assign(ACCRETION, { starHitScale: saved.starHitScale, starStick: saved.starStick })
    Object.assign(BLACK_HOLE, { absorbStick: saved.absorbStick })
  }
}

function simulateVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate): VariantRun {
  const started = performance.now()
  const region = createGameRegion(seed, spec.inflow ? {} : { disable: ['inflow'] })
  region.restore(snapshot)
  const { halo, cx, cy, hole } = candidate
  const rd = DISC_SCALE * halo.radius90
  const hv = haloVelocity(region.bodies, halo)
  const core = meanVelocityWithin(region.bodies, cx, cy, CORE_FRACTION * halo.radius90)
  const table = spec.smooth ? absorbHaloIntoField(region, halo, cx, cy) : null
  const pruned = spec.prune.length === 0 ? 0 : pruneWithin(region, spec.prune, cx, cy, spec.pruneReach * halo.radius90)
  const tally: Tally = { ssProbePair: 0, ssProbeOther: 0, blackHole: 0, other: 0, discAll: 0, discProbe: 0 }
  const probeIds = new Set<number>()
  instrumentLosses(region, probeIds, tally)

  const profile = enclosedProfile(region.bodies, cx, cy)
  const massAt: MassAt = (r) => enclosedMass(profile, r) + (table === null ? 0 : fieldEnclosed(table, r))
  const vcRd = circularSpeed(massAt, rd)
  const coreOffset = Math.hypot(core.vx - hv.vx, core.vy - hv.vy) / vcRd
  const fieldMass = massAt(rd)

  const centre: Centre = { x: cx, y: cy, vx: hv.vx, vy: hv.vy }
  if (table !== null) {
    const { field, system } = smoothHalo(table, centre)
    region.forces.push(field)
    region.scheduler.add(system)
  }
  if (spec.frozen) {
    region.forces.push(frozenHalo(halo.members))
  }
  if (spec.theta !== null) {
    region.solver = new AutoGravity(TREE_THRESHOLD, spec.theta)
  }

  const ids = addProbes(region, halo, { cx, cy }, massAt, hv, spec.mass, new Rng(PROBE_SEED))
  for (const id of ids) {
    probeIds.add(id)
  }
  const r90 = halo.radius90
  refreshCentre(region.bodies, halo, centre, table !== null)
  region.computeAccelerations()
  if (SELF_CONSISTENT) {
    setCircularSpeeds(region, ids, cx, cy, massAt)
  }
  const launchRatio = launchBalance(region, ids, cx, cy, massAt)
  const rows: Sample[] = [measure(region, ids, massAt, 0, tally, centre, r90, rd, vcRd)]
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
    rows.push(measure(region, ids, massAt, t, tally, centre, r90, rd, vcRd))
  }
  return {
    seed,
    name: spec.name,
    available: true,
    members: halo.members.length,
    r90,
    hole,
    rd,
    vcRd,
    period: (2 * Math.PI * rd) / vcRd,
    coreOffset,
    probes: ids.length,
    pruned,
    probeMass: ids.length * spec.mass,
    fieldMass,
    launchRatio,
    wall: (performance.now() - started) / 1000,
    truncatedAt,
    rows,
  }
}

function runVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate | undefined): VariantRun {
  if (candidate === undefined) {
    return {
      seed,
      name: spec.name,
      available: false,
      members: 0,
      r90: NaN,
      hole: null,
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

function fidelityCheck(region: Region, seed: number, snapshot: Snapshot): string {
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

function fmt(x: number, digits = 2): string {
  if (Number.isNaN(x)) {
    return 'n/a'
  }
  if (x === Infinity) {
    return 'never'
  }
  return x.toFixed(digits)
}

function fmtSeconds(t: number): string {
  return Number.isFinite(t) ? `${t.toFixed(0)}s` : Number.isNaN(t) ? 'n/a' : 'never'
}

const CELLS: { head: string; width: number; digits: number }[] = [
  { head: 't', width: 4, digits: 0 },
  { head: 'surv', width: 4, digits: 0 },
  { head: 'a.vr', width: 7, digits: 3 },
  { head: 'a.vrR', width: 7, digits: 3 },
  { head: 'a.vt', width: 7, digits: 3 },
  { head: 'a.vtR', width: 7, digits: 3 },
  { head: 'a.sig', width: 7, digits: 2 },
  { head: 'a.v/s', width: 7, digits: 2 },
  { head: 'b.vr', width: 7, digits: 3 },
  { head: 'b.vrR', width: 7, digits: 3 },
  { head: 'b.vt', width: 7, digits: 3 },
  { head: 'b.vtR', width: 7, digits: 3 },
  { head: 'b.sig', width: 7, digits: 2 },
  { head: 'b.v/s', width: 7, digits: 2 },
  { head: 'rHalf', width: 6, digits: 1 },
  { head: 'inR90', width: 6, digits: 3 },
  { head: 'off/Rd', width: 7, digits: 3 },
  { head: 'dvRel', width: 7, digits: 3 },
  { head: 'ssPP', width: 5, digits: 0 },
  { head: 'ssPX', width: 5, digits: 0 },
  { head: 'BH', width: 4, digits: 0 },
  { head: 'other', width: 6, digits: 0 },
  { head: 'discAll', width: 7, digits: 0 },
  { head: 'coll100', width: 8, digits: 3 },
]

function tableHeader(): string {
  return CELLS.map((c) => c.head.padStart(c.width)).join(' ')
}

function tableLine(values: number[]): string {
  return values.map((v, i) => fmt(v, CELLS[i].digits).padStart(CELLS[i].width)).join(' ')
}

function discRates(run: VariantRun): number[] {
  return run.rows.map((row, k) => {
    if (k === 0) {
      return NaN
    }
    const prev = run.rows[k - 1]
    const starSeconds = ((prev.survivors + row.survivors) / 2) * (row.t - prev.t)
    return starSeconds > 0 ? (row.losses.discAll - prev.losses.discAll) / (starSeconds / 100) : NaN
  })
}

function starSecondsOf(run: VariantRun): number {
  let total = 0
  for (let k = 1; k < run.rows.length; k++) {
    const prev = run.rows[k - 1]
    const row = run.rows[k]
    total += ((prev.survivors + row.survivors) / 2) * (row.t - prev.t)
  }
  return total
}

function kinValues(k: Kin): number[] {
  return [k.vr, k.vrRms, k.vt, k.vtRes, k.sigma, k.vOverSigma]
}

function valuesOf(row: Sample, rate: number): number[] {
  const l = row.losses
  return [
    row.t,
    row.survivors,
    ...kinValues(row.a),
    ...kinValues(row.b),
    row.rHalf,
    row.inR90,
    row.offset,
    row.dvRel,
    l.ssProbePair,
    l.ssProbeOther,
    l.blackHole,
    l.other,
    l.discAll,
    rate,
  ]
}

function seriesOf(run: VariantRun): number[][] {
  const rates = discRates(run)
  return run.rows.map((row, k) => valuesOf(row, rates[k]))
}

function printRun(run: VariantRun): void {
  if (!run.available) {
    console.log(`seed ${run.seed} variant ${run.name}: n/a (no candidate halo)`)
    return
  }
  const hole = run.hole === null ? 'none' : `mass ${fmt(run.hole, 1)}`
  const cut = run.truncatedAt === null ? '' : ` WALL-CAP at ${run.truncatedAt}s`
  console.log(
    `seed ${run.seed} variant ${run.name}: halo members ${run.members} r90 ${fmt(run.r90, 1)} BH-in-r90 ${hole} pruned ${run.pruned} Rd ${fmt(run.rd, 1)} vc(Rd) ${fmt(run.vcRd, 3)} period ${fmt(run.period, 1)}s core-offset/vc(Rd) ${fmt(run.coreOffset, 3)} probes ${run.probes} probe-mass ${fmt(run.probeMass, 1)} enclosed-mass-in-Rd ${fmt(run.fieldMass, 1)} launch a_in/(vc^2/r) ${fmt(run.launchRatio, 3)} launch ${SELF_CONSISTENT ? 'self-consistent' : 'analytic'} wall ${run.wall.toFixed(0)}s${cut}`,
  )
  console.log(tableHeader())
  for (const values of seriesOf(run)) {
    console.log(tableLine(values))
  }
}

function firstBelow(rows: Sample[], pick: (row: Sample) => number, threshold: number): number {
  const hit = rows.find((row) => Number.isFinite(pick(row)) && pick(row) < threshold)
  return hit === undefined ? Infinity : hit.t
}

function atCheckpoint(group: VariantRun[], t: number, pick: (row: Sample) => number): number {
  return median(group.map((r) => {
    const row = r.rows.find((x) => x.t === t)
    return row === undefined ? NaN : pick(row)
  }))
}

const METRICS: { label: string; pick: (row: Sample) => number }[] = [
  { label: 'v/sig_local frame a (field centre)', pick: (row) => row.a.vOverSigma },
  { label: 'v/sig_local frame b (probe CM)', pick: (row) => row.b.vOverSigma },
]

function aggregate(runs: VariantRun[]): void {
  const specs = VARIANTS.filter((spec) => runs.some((r) => r.name === spec.name && r.available))
  for (const spec of specs) {
    const group = runs.filter((r) => r.name === spec.name && r.available)
    const seeds = group.map((r) => r.seed).join(',')
    const capped = group.filter((r) => r.truncatedAt !== null).map((r) => `seed ${r.seed} at ${r.truncatedAt}s`)
    console.log(
      `variant ${spec.name} median over seeds [${seeds}]  period ${fmt(median(group.map((r) => r.period)), 1)}s  vc(Rd) ${fmt(median(group.map((r) => r.vcRd)), 3)}  core-offset ${fmt(median(group.map((r) => r.coreOffset)), 3)}  pruned ${fmt(median(group.map((r) => r.pruned)), 0)}  enclosed-mass-in-Rd ${fmt(median(group.map((r) => r.fieldMass)), 1)}  probe-mass ${fmt(median(group.map((r) => r.probeMass)), 1)}  wall-capped: ${capped.length === 0 ? 'none' : capped.join('; ')}`,
    )
    console.log(tableHeader())
    const all = group.map(seriesOf)
    const length = Math.max(...group.map((r) => r.rows.length))
    for (let k = 0; k < length; k++) {
      const present = all.filter((s) => s.length > k)
      const values = CELLS.map((_, c) => median(present.map((s) => s[k][c])))
      console.log(tableLine(values))
    }
    for (const metric of METRICS) {
      for (const threshold of THRESHOLDS) {
        const times = group.map((r) => firstBelow(r.rows, (row) => metric.pick(row), threshold))
        const orbits = group.map((r, k) => (Number.isFinite(times[k]) ? times[k] / r.period : Infinity))
        console.log(
          `  first ${metric.label} < ${threshold}: median ${fmtSeconds(median(times))} = ${fmt(median(orbits), 2)} orbits at R_d (per seed ${times.map(fmtSeconds).join(', ')}; orbits ${orbits.map((o) => fmt(o, 2)).join(', ')})`,
        )
      }
    }
    for (const t of SUMMARY_TIMES) {
      console.log(
        `  at ${t} s medians over seeds: inR90 ${fmt(atCheckpoint(group, t, (row) => row.inR90), 3)}  rHalf ${fmt(atCheckpoint(group, t, (row) => row.rHalf), 1)}  a.v/s ${fmt(atCheckpoint(group, t, (row) => row.a.vOverSigma), 2)}  b.v/s ${fmt(atCheckpoint(group, t, (row) => row.b.vOverSigma), 2)}  a.vrR ${fmt(atCheckpoint(group, t, (row) => row.a.vrRms), 3)}  b.vrR ${fmt(atCheckpoint(group, t, (row) => row.b.vrRms), 3)}  offset ${fmt(atCheckpoint(group, t, (row) => row.offset), 3)}`,
      )
    }
    const finals = group.map((r) => r.rows[r.rows.length - 1].losses)
    const pool = (pick: (t: Tally) => number): number => finals.reduce((sum, t) => sum + pick(t), 0)
    const pp = pool((t) => t.ssProbePair)
    const po = pool((t) => t.ssProbeOther)
    const bh = pool((t) => t.blackHole)
    const other = pool((t) => t.other)
    const total = 2 * pp + po + bh + other
    const share = (count: number): string => (total > 0 ? `${((100 * count) / total).toFixed(1)}%` : 'n/a')
    const residual = Math.max(...group.map((r) => Math.max(...r.rows.map((row) => Math.abs(r.probes - row.survivors - lossTotal(row.losses))))))
    const pooledStarSeconds = group.reduce((sum, r) => sum + starSecondsOf(r), 0)
    const pooledDisc = pool((t) => t.discAll)
    const perSeedRate = group.map((r) => {
      const seconds = starSecondsOf(r)
      return seconds > 0 ? r.rows[r.rows.length - 1].losses.discAll / (seconds / 100) : NaN
    })
    console.log(
      `  losses over all seeds (final checkpoint, pooled): total ${total}  star-star p-p ${pp} (${share(2 * pp)} of losses as probe stars)  star-star p-x ${po} (${share(po)})  BH-absorbed ${bh} (${share(bh)})  other ${other} (${share(other)})  star-star share ${share(2 * pp + po)}`,
    )
    console.log(
      `  disc star-star collisions (CM inside probe r90), pooled: ${pooledDisc} in ${fmt(pooledStarSeconds / 100, 0)} probe-star*100s; per star per 100 s pooled ${fmt(pooledDisc / (pooledStarSeconds / 100), 3)}, median per seed ${fmt(median(perSeedRate), 3)}; loss-ledger residual max ${residual}`,
    )
  }
}

function runSeed(seed: number): VariantRun[] {
  const started = performance.now()
  const region = createGameRegion(seed)
  region.enqueue({ type: 'bang' })
  advance(region, PRE_SECONDS)
  const snapshot = region.snapshot()
  console.log(fidelityCheck(region, seed, snapshot))
  const scan = createGameRegion(seed)
  scan.restore(snapshot)
  const candidates = halos(scan.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).map((h) => candidateOf(scan.bodies, h))
  const bhFree = candidates.findIndex((c) => c.hole === null)
  console.log(
    `seed ${seed} at t=${PRE_SECONDS}s: halos ${candidates.length} members [${candidates.map((c) => c.halo.members.length).join(' ')}] BH-in-r90 [${candidates.map((c) => (c.hole === null ? 'none' : fmt(c.hole, 1))).join(' ')}] B target ${bhFree < 0 ? 'n/a' : bhFree === 0 ? 'same as main (largest halo is BH-free)' : `halo index ${bhFree}`}`,
  )
  const runs = ACTIVE.map((spec) => {
    const candidate = spec.pick === 'main' ? candidates[0] : bhFree >= 0 ? candidates[bhFree] : undefined
    const run = runVariant(seed, snapshot, spec, candidate)
    printRun(run)
    if (OUT !== undefined) {
      appendFileSync(OUT, `probe-json ${JSON.stringify(run)}\n`)
    }
    return run
  })
  const steps = Math.round(PRE_SECONDS / GAME_SIM.dt) + ACTIVE.length * Math.round(POST_SECONDS / GAME_SIM.dt)
  console.log(`seed ${seed} wall ${((performance.now() - started) / 1000).toFixed(1)} s, approx ${((performance.now() - started) / steps).toFixed(2)} ms/step`)
  return runs
}

if (MERGE !== undefined) {
  const runs: VariantRun[] = []
  for (const file of MERGE.split(',')) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.startsWith('probe-json ')) {
        runs.push(JSON.parse(line.slice('probe-json '.length)) as VariantRun)
      }
    }
  }
  aggregate(runs)
} else {
  const all: VariantRun[] = []
  for (const seed of SEEDS) {
    all.push(...runSeed(seed))
  }
  aggregate(all)
}
