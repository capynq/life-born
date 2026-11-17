import { appendFileSync, readFileSync } from 'node:fs'
import { GAME_SIM } from '../src/config'
import type { Region } from '../src/engine/region'
import type { Snapshot } from '../src/engine/snapshot'
import { type Bodies, Kind, radiusFor } from '../src/sim/bodies'
import { halos, type Halo } from '../src/sim/fof'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'
import { centreOf, halfMassRadius, spinOf } from './discSpin'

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
const OUT = env.OUT
const MERGE = env.MERGE

const CHECK_SECONDS = 60
const HALO_LINKING = 0.2
const HALO_MIN_MEMBERS = 20
const SHRINK = 0.7
const CORE_FRACTION = 0.2
const DISC_SCALE = 0.2
const PROBE_PAIRS = 25
const PROBE_MASS = 3
const LIGHT_PROBE_MASS = 0.5
const DISPERSION = 0.05
const PROBE_SEED = 7919
const THRESHOLDS = [1.5, 1.0]
const FIDELITY_STEPS = 100
const SOFTENING = GAME_SIM.softening

interface VariantSpec {
  name: string
  mass: number
  pick: 'main' | 'bhFree'
}

const VARIANTS: VariantSpec[] = [
  { name: 'main', mass: PROBE_MASS, pick: 'main' },
  { name: 'B', mass: PROBE_MASS, pick: 'bhFree' },
  { name: 'C', mass: LIGHT_PROBE_MASS, pick: 'main' },
]

interface Candidate {
  halo: Halo
  cx: number
  cy: number
  hole: number | null
}

interface Sample {
  t: number
  survivors: number
  probeMass: number
  spin: number
  localSpin: number
  sigmaLocal: number
  rHalf: number
  vtRatio: number
  circRatio: number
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
  rows: Sample[]
}

interface Profile {
  radii: Float64Array
  cumulative: Float64Array
}

function advance(region: Region, seconds: number): void {
  const steps = Math.round(seconds / GAME_SIM.dt)
  for (let s = 0; s < steps; s++) {
    region.step()
  }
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

function circularSpeed(profile: Profile, r: number): number {
  const m = enclosedMass(profile, r)
  const r2 = r * r
  return Math.sqrt((GAME_SIM.G * m * r2) / Math.pow(r2 + SOFTENING * SOFTENING, 1.5))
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

function addProbes(region: Region, halo: Halo, centre: { cx: number; cy: number }, profile: Profile, mass: number, rng: Rng): number[] {
  const hv = haloVelocity(region.bodies, halo)
  const rd = DISC_SCALE * halo.radius90
  const rMax = 2 * halo.radius90
  const radius = radiusFor(Kind.Star, mass)
  const ids: number[] = []
  for (let p = 0; p < PROBE_PAIRS; p++) {
    const u1 = Math.max(rng.next(), 1e-12)
    const u2 = Math.max(rng.next(), 1e-12)
    const r = Math.min(rMax, Math.max(SOFTENING, -rd * Math.log(u1 * u2)))
    const theta = 2 * Math.PI * rng.next()
    const vc = circularSpeed(profile, r)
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

function median(values: number[]): number {
  const v = values.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b)
  if (v.length === 0) {
    return NaN
  }
  const mid = v.length >> 1
  return v.length % 2 === 1 ? v[mid] : (v[mid - 1] + v[mid]) / 2
}

function measure(region: Region, ids: number[], profile: Profile, t: number): Sample {
  const { bodies } = region
  const alive = ids.map((id) => bodies.indexOf(id)).filter((i) => i >= 0 && bodies.kind[i] === Kind.Star)
  const probeMass = alive.reduce((sum, i) => sum + bodies.mass[i], 0)
  const spin = spinOf(bodies, alive)
  const rHalf = halfMassRadius(bodies, alive)
  const { cx, cy, mvx, mvy } = centreOf(bodies, alive)

  const vtRatios: number[] = []
  const circRatios: number[] = []
  let weight = 0
  let tangential = 0
  let resSq = 0
  for (const i of alive) {
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    if (r === 0) {
      continue
    }
    const ux = -ry / r
    const uy = rx / r
    const dvx = bodies.vx[i] - mvx
    const dvy = bodies.vy[i] - mvy
    const vt = dvx * ux + dvy * uy
    const vc = circularSpeed(profile, r)
    const m = bodies.mass[i]
    weight += m
    tangential += m * vt
    if (vc > 0) {
      vtRatios.push(Math.abs(vt) / vc)
      const aIn = -(bodies.ax[i] * rx + bodies.ay[i] * ry) / r
      circRatios.push(Math.sqrt(Math.max(0, r * aIn)) / vc)
      const ex = dvx - vc * ux
      const ey = dvy - vc * uy
      resSq += m * (ex * ex + ey * ey)
    }
  }
  const sigmaLocal = weight > 0 ? Math.sqrt(resSq / weight) : NaN
  const meanT = weight > 0 ? tangential / weight : NaN
  const localSpin = sigmaLocal > 0 ? Math.abs(meanT) / sigmaLocal : NaN
  return {
    t,
    survivors: alive.length,
    probeMass,
    spin,
    localSpin,
    sigmaLocal,
    rHalf,
    vtRatio: median(vtRatios),
    circRatio: median(circRatios),
  }
}

function runVariant(seed: number, snapshot: Snapshot, spec: VariantSpec, candidate: Candidate | undefined): VariantRun {
  if (candidate === undefined) {
    return { seed, name: spec.name, available: false, members: 0, r90: NaN, hole: null, rd: NaN, vcRd: NaN, period: NaN, coreOffset: NaN, rows: [] }
  }
  const region = createGameRegion(seed)
  region.restore(snapshot)
  const { halo, cx, cy, hole } = candidate
  const profile = enclosedProfile(region.bodies, cx, cy)
  const rd = DISC_SCALE * halo.radius90
  const vcRd = circularSpeed(profile, rd)
  const hv = haloVelocity(region.bodies, halo)
  const core = meanVelocityWithin(region.bodies, cx, cy, CORE_FRACTION * halo.radius90)
  const coreOffset = Math.hypot(core.vx - hv.vx, core.vy - hv.vy) / vcRd
  const ids = addProbes(region, halo, { cx, cy }, profile, spec.mass, new Rng(PROBE_SEED))
  region.computeAccelerations()
  const rows: Sample[] = [measure(region, ids, profile, 0)]
  const stepsPerCheck = Math.round(CHECK_SECONDS / GAME_SIM.dt)
  const checks = Math.round(POST_SECONDS / CHECK_SECONDS)
  for (let k = 1; k <= checks; k++) {
    for (let s = 0; s < stepsPerCheck; s++) {
      region.step()
    }
    rows.push(measure(region, ids, profile, k * CHECK_SECONDS))
  }
  return {
    seed,
    name: spec.name,
    available: true,
    members: halo.members.length,
    r90: halo.radius90,
    hole,
    rd,
    vcRd,
    period: (2 * Math.PI * rd) / vcRd,
    coreOffset,
    rows,
  }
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

function printRun(run: VariantRun): void {
  if (!run.available) {
    console.log(`seed ${run.seed} variant ${run.name}: n/a (no candidate halo)`)
    return
  }
  const hole = run.hole === null ? 'none' : `mass ${fmt(run.hole, 1)}`
  console.log(
    `seed ${run.seed} variant ${run.name}: halo members ${run.members} r90 ${fmt(run.r90, 1)} BH-in-r90 ${hole} Rd ${fmt(run.rd, 1)} vc(Rd) ${fmt(run.vcRd, 3)} period ${fmt(run.period, 1)}s core-offset/vc(Rd) ${fmt(run.coreOffset, 3)}`,
  )
  console.log('  t(s)  survivors  probe-mass  v/sigma  v/sigma-local  r_half  |vt|/vc  circ(a_in/vc)')
  for (const row of run.rows) {
    console.log(
      `  ${String(row.t).padStart(4)}  ${String(row.survivors).padStart(9)}  ${fmt(row.probeMass, 1).padStart(10)}  ${fmt(row.spin).padStart(7)}  ${fmt(row.localSpin).padStart(14)}  ${fmt(row.rHalf, 1).padStart(6)}  ${fmt(row.vtRatio, 3).padStart(7)}  ${fmt(row.circRatio, 3).padStart(13)}`,
    )
  }
}

function firstBelow(rows: Sample[], threshold: number): number {
  const hit = rows.find((row) => Number.isFinite(row.spin) && row.spin < threshold)
  return hit === undefined ? Infinity : hit.t
}

function aggregate(runs: VariantRun[]): void {
  for (const spec of VARIANTS) {
    const group = runs.filter((r) => r.name === spec.name && r.available)
    if (group.length === 0) {
      console.log(`variant ${spec.name}: no runs`)
      continue
    }
    const seeds = group.map((r) => r.seed).join(',')
    console.log(`variant ${spec.name} (mass ${spec.mass}) median over seeds [${seeds}]  period ${fmt(median(group.map((r) => r.period)), 1)}s  vc(Rd) ${fmt(median(group.map((r) => r.vcRd)), 3)}  core-offset ${fmt(median(group.map((r) => r.coreOffset)), 3)}  BH-in-r90 seeds ${group.filter((r) => r.hole !== null).length}/${group.length}`)
    console.log('  t(s)  survivors  probe-mass  v/sigma  v/sigma-local  r_half  |vt|/vc  circ(a_in/vc)')
    const length = Math.min(...group.map((r) => r.rows.length))
    for (let k = 0; k < length; k++) {
      const col = (pick: (row: Sample) => number): number => median(group.map((r) => pick(r.rows[k])))
      console.log(
        `  ${String(group[0].rows[k].t).padStart(4)}  ${fmt(col((x) => x.survivors), 0).padStart(9)}  ${fmt(col((x) => x.probeMass), 1).padStart(10)}  ${fmt(col((x) => x.spin)).padStart(7)}  ${fmt(col((x) => x.localSpin)).padStart(14)}  ${fmt(col((x) => x.rHalf), 1).padStart(6)}  ${fmt(col((x) => x.vtRatio), 3).padStart(7)}  ${fmt(col((x) => x.circRatio), 3).padStart(13)}`,
      )
    }
    for (const threshold of THRESHOLDS) {
      const times = group.map((r) => firstBelow(r.rows, threshold))
      const orbits = group.map((r, k) => (Number.isFinite(times[k]) ? times[k] / r.period : Infinity))
      console.log(
        `  first v/sigma < ${threshold}: median ${fmtSeconds(median(times))} (per seed ${times.map(fmtSeconds).join(', ')}); in orbits at R_d: median ${fmt(median(orbits), 2)} (per seed ${orbits.map((o) => fmt(o, 2)).join(', ')})`,
      )
    }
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
  const runs = VARIANTS.map((spec) => {
    const candidate = spec.pick === 'main' ? candidates[0] : bhFree >= 0 ? candidates[bhFree] : undefined
    return runVariant(seed, snapshot, spec, candidate)
  })
  for (const run of runs) {
    printRun(run)
    if (OUT !== undefined) {
      appendFileSync(OUT, `probe-json ${JSON.stringify(run)}\n`)
    }
  }
  const steps = Math.round(PRE_SECONDS / GAME_SIM.dt) + VARIANTS.length * Math.round(POST_SECONDS / GAME_SIM.dt)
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
