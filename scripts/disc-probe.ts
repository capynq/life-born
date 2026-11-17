import { appendFileSync, readFileSync } from 'node:fs'
import { ACCRETION, BLACK_HOLE, EXPANSION, GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import type { Snapshot } from '../src/engine/snapshot'
import type { ForceField, System } from '../src/engine/systems'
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
const POST_SECONDS = numberEnv('POST', 600)
const WALL_CAP_SECONDS = numberEnv('WALL', 1500)
const FULL_DISC = numberEnv('FULL_DISC', 0.2)
const OUT = env.OUT
const MERGE = env.MERGE

const FINE_STEP_SECONDS = 2
const FINE_UNTIL_SECONDS = 30
const COARSE_STEP_SECONDS = 30
const HALO_LINKING = 0.2
const HALO_MIN_MEMBERS = 20
const SHRINK = 0.7
const CORE_FRACTION = 0.2
const PROBE_PAIRS = 25
const TEST_MASS = 0.005
const GAME_MASS = 3
const DISPERSION = 0.05
const PROBE_SEED = 7919
const TOOMRE_SEED = 104729
const TOOMRE_Q = 1.5
const THRESHOLDS = [3, 1.5, 1.0]
const SUMMARY_TIMES = [120, 300, 600]
const FIDELITY_STEPS = 100
const SOFTENING = GAME_SIM.softening
const FIELD_BINS = 64
const SELF_CONSISTENT = env.LAUNCH !== 'analytic'

const NON_DM: number[] = [Kind.Dust, Kind.Star, Kind.BlackHole, Kind.Planet, Kind.Comet]
const ALL_KINDS: number[] = [...NON_DM, Kind.DarkMatter]

interface PruneRule {
  kinds: number[]
  inner: number
  outer: number
  exceptHalo: boolean
}

function rule(kinds: number[], inner = 0, outer = Infinity, exceptHalo = false): PruneRule {
  return { kinds, inner, outer, exceptHalo }
}

const ISO_RULES: PruneRule[] = [rule(ALL_KINDS)]

interface VariantSpec {
  name: string
  mass: number
  smooth: boolean
  inflow: boolean
  launch: 'cold' | 'toomre'
  discScale: number
  rules: PruneRule[]
  collisions: 'off' | 'on'
  hitScale: number
  stickZero: boolean
  grain: number | null
  probeSoft: number | null
  dustDust: 'merge' | 'none'
}

function variant(name: string, overrides: Partial<VariantSpec> = {}): VariantSpec {
  return {
    name,
    mass: TEST_MASS,
    smooth: true,
    inflow: false,
    launch: 'cold',
    discScale: 0.2,
    rules: [],
    collisions: 'off',
    hitScale: ACCRETION.starHitScale,
    stickZero: false,
    grain: null,
    probeSoft: null,
    dustDust: 'merge',
    ...overrides,
  }
}

const TOOMRE_ISO = { mass: GAME_MASS, launch: 'toomre' as const, rules: ISO_RULES }
const FULL_ENV = { smooth: false, inflow: true, rules: [] as PruneRule[], mass: GAME_MASS, launch: 'toomre' as const, discScale: FULL_DISC }

const VARIANTS: VariantSpec[] = [
  variant('CLEAN-noinflow-m0.005', { rules: [rule(NON_DM, 0, 2)] }),
  variant('ISO-m0.005', { rules: ISO_RULES }),
  variant('R1', { smooth: false, rules: [rule(NON_DM), rule([Kind.DarkMatter], 0, Infinity, true)] }),
  variant('R2', { rules: [rule([Kind.Star, Kind.BlackHole, Kind.Planet, Kind.Comet, Kind.DarkMatter]), rule([Kind.Dust], 2)] }),
  variant('R3', { rules: [rule([Kind.Dust, Kind.Planet, Kind.Comet, Kind.DarkMatter]), rule([Kind.Star, Kind.BlackHole], 2)] }),
  variant('R4', { rules: [rule(NON_DM, 0, 2)] }),
  variant('R5', { inflow: true, rules: ISO_RULES }),
  variant('R6', { smooth: false, inflow: true }),
  variant('S1', { ...TOOMRE_ISO }),
  variant('S2', { ...TOOMRE_ISO, discScale: 0.1 }),
  variant('S3', { discScale: 0.1, rules: ISO_RULES }),
  variant('C1', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.03, stickZero: true }),
  variant('C2', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.01, stickZero: true }),
  variant('C3', { ...TOOMRE_ISO, collisions: 'on', hitScale: 0.003, stickZero: true }),
  variant('F-C1', { ...FULL_ENV, collisions: 'on', hitScale: 0.03, stickZero: true }),
  variant('F-C2', { ...FULL_ENV, collisions: 'on', hitScale: 0.01, stickZero: true }),
  variant('F-C3', { ...FULL_ENV, collisions: 'on', hitScale: 0.003, stickZero: true }),
  variant('F-C1-DDN', { ...FULL_ENV, collisions: 'on', hitScale: 0.03, stickZero: true, dustDust: 'none' }),
  variant('G4', { rules: ISO_RULES, grain: 4 }),
  variant('G12', { rules: ISO_RULES, grain: 12 }),
  variant('G30', { rules: ISO_RULES, grain: 30 }),
  variant('R3NB', { rules: [rule([Kind.Dust, Kind.Planet, Kind.Comet, Kind.DarkMatter, Kind.BlackHole]), rule([Kind.Star], 2)] }),
  variant('S1E8', { ...TOOMRE_ISO, probeSoft: 8 }),
  variant('S1E12', { ...TOOMRE_ISO, probeSoft: 12 }),
  variant('S2E8', { ...TOOMRE_ISO, discScale: 0.1, probeSoft: 8 }),
  variant('S2E12', { ...TOOMRE_ISO, discScale: 0.1, probeSoft: 12 }),
  variant('S3N', { discScale: 0.1, rules: [rule(NON_DM, 0, 2)] }),
]

const DEFAULT_ACTIVE = ['ISO-m0.005', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'S1', 'S2', 'S3', 'C1', 'C2', 'C3']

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
  holeDist: number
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
  hostRHalf: number
  hostDrift: number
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
  holeDist: number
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
  let holeDist = NaN
  for (let i = 0; i < bodies.count; i++) {
    const dist = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
    if (bodies.kind[i] === Kind.BlackHole && dist < halo.radius90 && (hole === null || bodies.mass[i] > hole)) {
      hole = bodies.mass[i]
      holeDist = dist
    }
  }
  return { halo, cx, cy, hole, holeDist }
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

function probeEnclosedFraction(x: number): number {
  return 1 - (1 + x) * Math.exp(-x)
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

const PROBE_SOLVER_MASS = 1e-9

function grainField(members: { x: number; y: number; m: number }[], eps: number): ForceField {
  const eps2 = eps * eps
  return {
    id: 'probe.grain',
    apply(region: Region): void {
      const { bodies, config } = region
      for (let i = 0; i < bodies.count; i++) {
        let ax = 0
        let ay = 0
        for (const s of members) {
          const dx = s.x - bodies.x[i]
          const dy = s.y - bodies.y[i]
          const f = (config.G * s.m) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
          ax += f * dx
          ay += f * dy
        }
        bodies.ax[i] += ax
        bodies.ay[i] += ay
      }
    },
  }
}

function probeSelfField(ids: number[], mass: number, eps: number): ForceField {
  const eps2 = eps * eps
  return {
    id: 'probe.selfSoft',
    apply(region: Region): void {
      const { bodies, config } = region
      const alive = indicesOf(bodies, ids)
      for (const i of alive) {
        let ax = 0
        let ay = 0
        for (const j of alive) {
          if (j !== i) {
            const dx = bodies.x[j] - bodies.x[i]
            const dy = bodies.y[j] - bodies.y[i]
            const f = (config.G * mass) / Math.pow(dx * dx + dy * dy + eps2, 1.5)
            ax += f * dx
            ay += f * dy
          }
        }
        bodies.ax[i] += ax
        bodies.ay[i] += ay
      }
    },
  }
}

function hostStats(bodies: Bodies, halo: Halo, cx: number, cy: number): { hostRHalf: number; hostDrift: number } {
  const idx = indicesOf(bodies, halo.members)
  if (idx.length === 0) {
    return { hostRHalf: NaN, hostDrift: NaN }
  }
  const c = centreOf(bodies, idx)
  return { hostRHalf: halfMassRadius(bodies, idx), hostDrift: Math.hypot(c.cx - cx, c.cy - cy) }
}

function pruneByRules(region: Region, rules: PruneRule[], halo: Halo, cx: number, cy: number, r90: number): number {
  const { bodies } = region
  const members = new Set(halo.members)
  const doomed: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    const id = bodies.id[i]
    const dist = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
    for (const r of rules) {
      if (!r.kinds.includes(kind)) {
        continue
      }
      if (r.exceptHalo && members.has(id)) {
        continue
      }
      if (dist >= r.inner * r90 && dist < r.outer * r90) {
        doomed.push(id)
        break
      }
    }
  }
  for (const id of doomed) {
    region.removeBody(bodies.indexOf(id))
  }
  return doomed.length
}

function addProbes(region: Region, halo: Halo, rd: number, centre: { cx: number; cy: number }, massAt: MassAt, hv: { vx: number; vy: number }, mass: number, rng: Rng): number[] {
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

function toomreDispersion(massAt: MassAt, r: number, rd: number, mtot: number): { sigR: number; sigPhi: number } {
  const h = 0.01 * r
  const v = circularSpeed(massAt, r)
  const dv = (circularSpeed(massAt, r + h) - circularSpeed(massAt, r - h)) / (2 * h)
  const kappa = Math.sqrt(Math.max(1e-12, (2 * v / r) * (v / r + dv)))
  const surface = (mtot / (2 * Math.PI * rd * rd)) * Math.exp(-r / rd)
  const sigR = (TOOMRE_Q * 3.36 * GAME_SIM.G * surface) / kappa
  const omega = v / r
  return { sigR, sigPhi: (sigR * kappa) / (2 * omega) }
}

function setToomreVelocities(region: Region, ids: number[], hv: { vx: number; vy: number }, cx: number, cy: number, massAt: MassAt, rd: number, mtot: number): void {
  const { bodies } = region
  const rng = new Rng(TOOMRE_SEED)
  for (let p = 0; p < ids.length; p += 2) {
    const i = bodies.indexOf(ids[p])
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    const rhx = rx / r
    const rhy = ry / r
    const ux = -ry / r
    const uy = rx / r
    const aIn = -(bodies.ax[i] * rhx + bodies.ay[i] * rhy)
    const { sigR, sigPhi } = toomreDispersion(massAt, r, rd, mtot)
    const drift = sigR * sigR * (2 * r / rd - 0.5)
    const vt = Math.sqrt(Math.max(0, r * aIn - drift))
    const vr = sigR * rng.gaussian()
    const vtRes = sigPhi * rng.gaussian()
    const relX = vr * rhx + (vt + vtRes) * ux
    const relY = vr * rhy + (vt + vtRes) * uy
    bodies.vx[i] = hv.vx + relX
    bodies.vy[i] = hv.vy + relY
    const j = bodies.indexOf(ids[p + 1])
    bodies.vx[j] = hv.vx - relX
    bodies.vy[j] = hv.vy - relY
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
    ratios.push(aIn / (circularSpeed(massAt, r) ** 2 / r))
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

function measure(region: Region, ids: number[], massAt: MassAt, t: number, tally: Tally, centre: Centre, r90: number, rd: number, vcRd: number): Sample {
  const { bodies } = region
  const alive = indicesOf(bodies, ids).filter((i) => bodies.kind[i] === Kind.Star)
  const probeCentre = centreOf(bodies, alive)
  const frameB: Centre = { x: probeCentre.cx, y: probeCentre.cy, vx: probeCentre.mvx, vy: probeCentre.mvy }
  const inside = alive.filter((i) => Math.hypot(bodies.x[i] - frameB.x, bodies.y[i] - frameB.y) < r90).length
  return {
    t,
    survivors: alive.length,
    hostRHalf: NaN,
    hostDrift: NaN,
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
  const saved = { starHitScale: ACCRETION.starHitScale, starStick: ACCRETION.starStick, absorbStick: BLACK_HOLE.absorbStick, dustDust: ACCRETION.dustDust }
  Object.assign(ACCRETION, { dustDust: spec.dustDust })
  if (spec.collisions === 'off') {
    Object.assign(ACCRETION, { starHitScale: 0, starStick: 0 })
    Object.assign(BLACK_HOLE, { absorbStick: 0 })
  } else {
    Object.assign(ACCRETION, { starHitScale: spec.hitScale, starStick: spec.stickZero ? 0 : saved.starStick })
  }
  try {
    return run()
  } finally {
    Object.assign(ACCRETION, { starHitScale: saved.starHitScale, starStick: saved.starStick, dustDust: saved.dustDust })
    Object.assign(BLACK_HOLE, { absorbStick: saved.absorbStick })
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

function runVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate | undefined): VariantRun {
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
  { head: 'inR90b', width: 7, digits: 3 },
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
    `seed ${run.seed} variant ${run.name}: halo members ${run.members} r90 ${fmt(run.r90, 1)} BH-in-r90 ${hole} pruned ${run.pruned} Rd ${fmt(run.rd, 1)} vc(Rd) ${fmt(run.vcRd, 3)} period ${fmt(run.period, 1)}s core-offset/vc(Rd) ${fmt(run.coreOffset, 3)} probes ${run.probes} probe-mass ${fmt(run.probeMass, 1)} enclosed-mass-in-Rd ${fmt(run.fieldMass, 1)} launch a_in/(vc^2/r) ${fmt(run.launchRatio, 3)} wall ${run.wall.toFixed(0)}s${cut}`,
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
  return median(
    group.map((r) => {
      const row = r.rows.find((x) => x.t === t)
      return row === undefined ? NaN : pick(row)
    }),
  )
}

function summarize(runs: VariantRun[]): void {
  for (const spec of VARIANTS) {
    const group = runs.filter((r) => r.name === spec.name && r.available)
    if (group.length === 0) {
      continue
    }
    const seeds = group.map((r) => r.seed).join(',')
    const pickB = (row: Sample): number => row.b.vOverSigma
    const pickA = (row: Sample): number => row.a.vOverSigma
    console.log(`${spec.name} seeds [${seeds}]  Rd ${fmt(median(group.map((r) => r.rd)), 1)}  period ${fmt(median(group.map((r) => r.period)), 1)}s  probe-mass ${fmt(median(group.map((r) => r.probeMass)), 1)}  enclosed-in-Rd ${fmt(median(group.map((r) => r.fieldMass)), 1)}  launch-ratio ${fmt(median(group.map((r) => r.launchRatio)), 3)}  pruned ${fmt(median(group.map((r) => r.pruned)), 0)}`)
    console.log(`  frame b (probe CM) v/sig at t=0 median ${fmt(atCheckpoint(group, 0, pickB), 2)}`)
    for (const threshold of THRESHOLDS) {
      const times = group.map((r) => firstBelow(r.rows, pickB, threshold))
      const orbits = group.map((r, k) => (Number.isFinite(times[k]) ? times[k] / r.period : Infinity))
      console.log(`  b v/sig < ${threshold}: median ${fmtSeconds(median(times))} = ${fmt(median(orbits), 2)} orb  per-seed ${times.map(fmtSeconds).join(' ')}  orbits ${orbits.map((o) => fmt(o, 2)).join(' ')}`)
    }
    for (const threshold of [1.0]) {
      const times = group.map((r) => firstBelow(r.rows, pickA, threshold))
      console.log(`  a v/sig < ${threshold}: median ${fmtSeconds(median(times))}  per-seed ${times.map(fmtSeconds).join(' ')}`)
    }
    for (const t of SUMMARY_TIMES) {
      console.log(
        `  t=${t}: b v/sig ${fmt(atCheckpoint(group, t, pickB), 2)}  a v/sig ${fmt(atCheckpoint(group, t, pickA), 2)}  inR90(b) ${fmt(atCheckpoint(group, t, (row) => row.inR90), 3)}  rHalf(b) ${fmt(atCheckpoint(group, t, (row) => row.rHalf), 1)}  survivors ${fmt(atCheckpoint(group, t, (row) => row.survivors), 0)}`,
      )
    }
    if (group.some((r) => Number.isFinite(r.rows[0].hostRHalf))) {
      for (const t of [0, 120, 300, 600]) {
        console.log(`  host t=${t}: r_half ${fmt(atCheckpoint(group, t, (row) => row.hostRHalf), 1)}  CM drift from centre ${fmt(atCheckpoint(group, t, (row) => row.hostDrift), 2)}`)
      }
    }
    console.log(`  ms/step median ${fmt(median(group.map((r) => (r.wall / (POST_SECONDS * 30)) * 1000)), 2)}`)
    if (env.PERSEED !== undefined) {
      for (const r of group) {
        const bh = r.hole === null ? 'none' : `mass ${fmt(r.hole, 1)} at ${fmt(r.holeDist, 1)} from centre`
        console.log(
          `  seed ${r.seed}: BH-in-r90 ${bh} | b<3 ${fmtSeconds(firstBelow(r.rows, pickB, 3))} | b<1.5 ${fmtSeconds(firstBelow(r.rows, pickB, 1.5))} | b<1 ${fmtSeconds(firstBelow(r.rows, pickB, 1))} | b v/s 120/300/600 ${fmt(r.rows.find((x) => x.t === 120)?.b.vOverSigma ?? NaN, 2)}/${fmt(r.rows.find((x) => x.t === 300)?.b.vOverSigma ?? NaN, 2)}/${fmt(r.rows.find((x) => x.t === 600)?.b.vOverSigma ?? NaN, 2)} | survivors600 ${r.rows[r.rows.length - 1].survivors} | inR90(b) 600 ${fmt(r.rows[r.rows.length - 1].inR90, 3)}`,
        )
      }
    }
    const survivorsEnd = group.map((r) => r.rows[r.rows.length - 1].survivors)
    const finals = group.map((r) => r.rows[r.rows.length - 1].losses)
    const pool = (pick: (t: Tally) => number): number => finals.reduce((sum, t) => sum + pick(t), 0)
    const events = pool((t) => t.ssProbePair + t.ssProbeOther)
    const removals = pool((t) => 2 * t.ssProbePair + t.ssProbeOther + t.blackHole + t.other)
    const starSeconds = group.reduce((sum, r) => sum + starSecondsOf(r), 0)
    console.log(
      `  survivors at end per seed ${survivorsEnd.join(' ')} (median ${fmt(median(survivorsEnd), 0)}); collisions ${events} (probe-probe ${pool((t) => t.ssProbePair)}, probe-other ${pool((t) => t.ssProbeOther)}); removals ${removals}; collisions per star per 100 s ${fmt(events / (starSeconds / 100), 4)}; wall-capped ${group.filter((r) => r.truncatedAt !== null).map((r) => `seed ${r.seed} at ${r.truncatedAt}s`).join('; ') || 'none'}`,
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
  console.log(
    `seed ${seed} at t=${PRE_SECONDS}s: halos ${candidates.length} members [${candidates.map((c) => c.halo.members.length).join(' ')}] BH-in-r90 [${candidates.map((c) => (c.hole === null ? 'none' : fmt(c.hole, 1))).join(' ')}]`,
  )
  const runs = ACTIVE.map((spec) => {
    const run = runVariant(seed, snapshot, spec, candidates[0])
    printRun(run)
    if (OUT !== undefined) {
      appendFileSync(OUT, `probe-json ${JSON.stringify(run)}\n`)
    }
    return run
  })
  console.log(`seed ${seed} wall ${((performance.now() - started) / 1000).toFixed(1)} s`)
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
  summarize(runs)
} else {
  const all: VariantRun[] = []
  for (const seed of SEEDS) {
    all.push(...runSeed(seed))
  }
  summarize(all)
}
