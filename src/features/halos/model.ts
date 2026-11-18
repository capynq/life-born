import { COSMIC, HALOS } from '../../config'
import type { Region } from '../../engine/region'

export const HALOS_FEATURE_ID = 'halos'
export const HALO_COLUMNS = 8
const TABLE_STEPS = 256
let concentration: number = HALOS.concentration

export interface MergedFrom {
  uid: number
  time: number
  mass: number
}

export interface HaloRecord {
  uid: number
  anchorId: number
  M: number
  r_t: number
  bornAt: number
  mergedFrom: MergedFrom[]
  grainsAbsorbed: number
  stellarMass: number
  starCount: number
  gasMass: number
  centralHoleId: number
  members: number[]
  massRef: number
}

export interface Candidate {
  members: number[]
  streak: number
}

export interface Capture {
  id: number
  uid: number
  passes: number
}

export interface Encounter {
  hostUid: number
  satUid: number
}

export interface HaloState {
  nextUid: number
  records: HaloRecord[]
  frozenLength: number
  candidates: Candidate[]
  captures: Capture[]
  encounters: Encounter[]
}

function mu(y: number): number {
  return Math.log(1 + y) - y / (1 + y)
}

function buildTable(value: number): Float64Array {
  const table = new Float64Array(TABLE_STEPS + 1)
  const norm = mu(value)
  for (let i = 0; i <= TABLE_STEPS; i++) {
    table[i] = mu((value * i) / TABLE_STEPS) / norm
  }
  table[TABLE_STEPS] = 1
  return table
}

function buildPotentialTable(value: number): Float64Array {
  const table = new Float64Array(TABLE_STEPS + 1)
  const norm = mu(value)
  const edge = value / (1 + value)
  for (let i = 0; i <= TABLE_STEPS; i++) {
    const x = i / TABLE_STEPS
    const inner = x > 0 ? Math.log(1 + value * x) / x : value
    table[i] = -(inner - edge) / norm
  }
  table[TABLE_STEPS] = -1
  return table
}

let TABLE = buildTable(concentration)
let POTENTIAL = buildPotentialTable(concentration)

export function rebuildTable(): void {
  concentration = HALOS.concentration
  TABLE = buildTable(concentration)
  POTENTIAL = buildPotentialTable(concentration)
}

export function potentialFraction(x: number): number {
  if (x >= 1) {
    return -1 / x
  }
  if (x <= 0) {
    return POTENTIAL[0]
  }
  const s = x * TABLE_STEPS
  const i = Math.floor(s)
  return POTENTIAL[i] + (s - i) * (POTENTIAL[i + 1] - POTENTIAL[i])
}

export function truePotential(M: number, rt: number, r: number, G: number): number {
  return (G * M / rt) * potentialFraction(r / rt)
}

export function enclosedTable(): Float64Array {
  return TABLE
}

export function enclosedFraction(x: number): number {
  if (x <= 0) {
    return 0
  }
  if (x >= 1) {
    return 1
  }
  const s = x * TABLE_STEPS
  const i = Math.floor(s)
  return TABLE[i] + (s - i) * (TABLE[i + 1] - TABLE[i])
}

export function enclosedSlope(x: number): number {
  if (x <= 0 || x >= 1) {
    return 0
  }
  const i = Math.floor(x * TABLE_STEPS)
  return (TABLE[i + 1] - TABLE[i]) * TABLE_STEPS
}

export function pullFactor(M: number, rt: number, r2: number, G: number, soft2: number): number {
  const denom = r2 + soft2
  if (denom <= 0) {
    return 0
  }
  const m = enclosedFraction(Math.sqrt(r2) / rt)
  return (-G * M * m) / (denom * Math.sqrt(denom))
}

export function pairForceOnA(
  out: Float64Array,
  MA: number,
  rtA: number,
  MB: number,
  rtB: number,
  dx: number,
  dy: number,
  G: number,
  soft2: number,
): void {
  const d2 = dx * dx + dy * dy
  const denom = d2 + soft2
  if (denom <= 0) {
    out[0] = 0
    out[1] = 0
    return
  }
  const m = enclosedFraction(Math.sqrt(d2) / (rtA + rtB))
  const f = (G * MA * MB * m) / (denom * Math.sqrt(denom))
  out[0] = f * dx
  out[1] = f * dy
}

export function shallowPotential(M: number, rt: number, r: number, G: number): number {
  return (-G * M * enclosedFraction(r / rt)) / Math.max(r, 1e-9)
}

export function potentialAt(M: number, rt: number, r: number, G: number): number {
  if (r >= rt) {
    return r > 0 ? -G * M / r : -Infinity
  }
  const rs = rt / concentration
  const outer = 1 / (rs + rt)
  if (r <= 0) {
    return (-G * M / mu(concentration)) * (1 / rs - outer)
  }
  return (-G * M / mu(concentration)) * (Math.log(1 + r / rs) / r - outer)
}

export function densityAt(M: number, rt: number, r: number): number {
  if (r <= 0 || r >= rt) {
    return 0
  }
  return (M * enclosedSlope(r / rt)) / (4 * Math.PI * r * r * rt)
}

export function dispersionSq(M: number, rt: number, G: number): number {
  return (G * M * enclosedFraction(1 / concentration)) / (rt / concentration)
}

export function frictionRate(knob: number, satelliteMass: number, hostMass: number, hostRt: number, r: number, vRel2: number, G: number): number {
  const rho = densityAt(hostMass, hostRt, r)
  const denom = vRel2 + dispersionSq(hostMass, hostRt, G)
  if (denom <= 0) {
    return 0
  }
  return (knob * G * G * satelliteMass * rho) / (denom * Math.sqrt(denom))
}

export function frictionKick(out: Float64Array, vx: number, vy: number, rate: number, dt: number): void {
  const f = 1 - Math.exp(-rate * dt)
  out[0] = -vx * f
  out[1] = -vy * f
}

export function sizeTarget(M: number): number {
  return HALOS.sizeFactor * Math.sqrt(M / COSMIC.dmMass)
}

export function relaxRadius(rt: number, M: number, G: number, dt: number, target: number): number {
  if (!(M > 0)) {
    return target
  }
  const tDyn = Math.sqrt((rt * rt * rt) / (G * M))
  if (!(tDyn > 0)) {
    return target
  }
  return rt + (target - rt) * (1 - Math.exp(-dt / tDyn))
}

export function emptyHaloState(): HaloState {
  return { nextUid: 0, records: [], frozenLength: 0, candidates: [], captures: [], encounters: [] }
}

export function haloStateOf(region: Region): HaloState {
  return region.state<HaloState>(HALOS_FEATURE_ID, emptyHaloState)
}

export function haloRecords(region: Region): readonly HaloRecord[] {
  if (!Object.hasOwn(region.featureState, HALOS_FEATURE_ID)) {
    return []
  }
  return haloStateOf(region).records
}
