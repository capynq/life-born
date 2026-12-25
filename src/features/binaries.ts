import { BINARY, DUST_CAP, STELLAR } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Flag, Kind, radiusFor, type Bodies } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { giantEngulfX } from '../systems/engulf'
import { keepsPlanet, novaThreshold, PAIR_STAGE_CODE, pairOf, rocheLobe, stableRange, type PairStageLabel, type Regime } from '../systems/binary'
import { systemOfStar } from '../systems/seed'
import { spiralIn } from './contactPairs'
import { emitEjecta } from './dustCap'
import { hideOrbits, markScorched, recordOf } from './planetSystems'
import { pairDeathMetals, takeMetal, traceEjecta, traceOf } from './metals'
import { windOff } from './remnantLimits'
import { noteBinaryBorn, noteBinaryCount, noteNova, noteOwed } from './starLedger'
import { fuelOf, setFuel } from './stellarFuel'

export type PairBreakCause = 'supernova' | 'typeIa'

export interface TidalFields {
  tidal: boolean
  angle: number
}

declare module '../engine/events' {
  interface EventMap {
    nova: { id: number; sysId: number; x: number; y: number; count: number; core: number }
    typeIa: { id: number; x: number; y: number; core: number }
    pairBroken: { id: number; x: number; y: number; cause: PairBreakCause; regime: Regime; lost: 0 | 1 }
  }
}

export const BINARY_COMPONENT = 'binary'

export const PAIR = {
  ceShrink: 0.3,
  ceContact: 0.02,
  donorMin: 0.05,
  runawayKick: 0.5,
  envelopeSpeedFactor: 1.2,
  typeIaSpeedFactor: 1.5,
  evolveHz: 2,
  ejectaClearance: 1,
} as const

const STREAM_SALT = 0x6b1d
const KICK_SALT = 0x3c7f
const UNIT_SCALE = 4294967296

export interface PairRecord {
  regime: Regime
  a0: number
  e: number
  a: number
  stage: PairStageLabel
  mA: number
  mB: number
  deadA: boolean
  deadB: boolean
  core: number
  fuelB: number
  owed: number
  novae: number
}

interface StreamState {
  rng: number
}

export function pairRecordOf(region: Region, id: number): PairRecord | undefined {
  if (!region.hasComponent(BINARY_COMPONENT)) {
    return undefined
  }
  return region.component<PairRecord>(BINARY_COMPONENT).get(id)
}

export function setPairRecord(region: Region, id: number, record: PairRecord): void {
  region.component<PairRecord>(BINARY_COMPONENT).set(id, record)
}

export function dropPairRecord(region: Region, id: number): void {
  if (region.hasComponent(BINARY_COMPONENT)) {
    region.component<PairRecord>(BINARY_COMPONENT).delete(id)
  }
}

export function primaryOf(record: PairRecord): 0 | 1 {
  return record.deadA ? 1 : 0
}

export function massAt(record: PairRecord, index: 0 | 1): number {
  return index === 0 ? record.mA : record.mB
}

export function setMassAt(record: PairRecord, index: 0 | 1, mass: number): void {
  if (index === 0) {
    record.mA = mass
  } else {
    record.mB = mass
  }
}

export function isDeadAt(record: PairRecord, index: 0 | 1): boolean {
  return index === 0 ? record.deadA : record.deadB
}

export function setDeadAt(record: PairRecord, index: 0 | 1, dead: boolean): void {
  if (index === 0) {
    record.deadA = dead
  } else {
    record.deadB = dead
  }
}

export function handOverFuel(region: Region, id: number, record: PairRecord): void {
  setFuel(region, id, record.fuelB)
  record.fuelB = 0
}

export function flagGiant(bodies: Bodies, index: number, fuel: number): void {
  if (fuel >= STELLAR.giantFrom) {
    bodies.flags[index] |= Flag.Giant
  } else {
    bodies.flags[index] &= ~Flag.Giant
  }
}

export function withStream<T>(region: Region, fn: () => T): T {
  const stream = region.state<StreamState>('binaries', () => ({ rng: hash32(region.seed, STREAM_SALT) }))
  const saved = region.rng.getState()
  region.rng.setState(stream.rng)
  try {
    return fn()
  } finally {
    stream.rng = region.rng.getState()
    region.rng.setState(saved)
  }
}

export function kickOf(seed: number, id: number, speed: number): { kx: number; ky: number } {
  const theta = (2 * Math.PI * hash32(seed, (id ^ KICK_SALT) >>> 0)) / UNIT_SCALE
  return { kx: speed * Math.cos(theta), ky: speed * Math.sin(theta) }
}

export function envelopeSpeed(bodies: Bodies, index: number, mass: number, G: number): number {
  const escape = Math.sqrt((2 * G * mass) / bodies.radius[index])
  return Math.max(DUST_CAP.ejectaSpeed, DUST_CAP.ejectaEscapeFactor * escape)
}

export function creditAccretion(region: Region, id: number, dm: number): void {
  const record = pairRecordOf(region, id)
  if (record === undefined || dm === 0) {
    return
  }
  const p = primaryOf(record)
  setMassAt(record, p, massAt(record, p) + dm)
}

export interface PairFrame {
  stage: number
  mA: number
  mB: number
  sep: number
}

export function pairFrameOf(region: Region, id: number): PairFrame | undefined {
  const record = pairRecordOf(region, id)
  if (record === undefined) {
    return undefined
  }
  return { stage: PAIR_STAGE_CODE[record.stage], mA: record.mA, mB: record.mB, sep: record.a }
}

export function noteBorn(region: Region, id: number, mass: number): void {
  if (!region.hasComponent(BINARY_COMPONENT)) {
    return
  }
  const pair = pairOf(region.seed, id, mass)
  if (!pair.binary) {
    return
  }
  const mA = pair.mA
  const mB = mass - mA
  hideOrbits(region, id, hiddenMaskOf(region.seed, id, pair))
  attachPair(region, id, { regime: pair.regime, a0: pair.a0, e: pair.e, mA, mB })
  noteBinaryBorn(region, pair.regime, mass)
}

export function hiddenMaskOf(seed: number, id: number, pair: { regime: Regime; a0: number; e: number }): number {
  const range = stableRange(pair.a0, pair.e, pair.regime)
  let hidden = 0
  for (const planet of systemOfStar(seed, id).planets) {
    if (planet.index < 32 && !keepsPlanet(range, planet.x)) {
      hidden |= 1 << planet.index
    }
  }
  return hidden >>> 0
}

export function attachPair(region: Region, id: number, pair: { regime: Regime; a0: number; e: number; mA: number; mB: number }): void {
  setPairRecord(region, id, {
    regime: pair.regime,
    a0: pair.a0,
    e: pair.e,
    a: pair.a0,
    stage: 'pair',
    mA: pair.mA,
    mB: pair.mB,
    deadA: false,
    deadB: false,
    core: 0,
    fuelB: 0,
    owed: 0,
    novae: 0,
  })
}

function emitDust(region: Region, index: number, vx: number, vy: number, mass: number, speed: number) {
  const { bodies } = region
  return withStream(region, () =>
    emitEjecta(region, bodies.x[index], bodies.y[index], vx, vy, mass, speed, bodies.radius[index] + PAIR.ejectaClearance),
  )
}

function drainOwed(region: Region, id: number, record: PairRecord): void {
  if (record.owed <= 0) {
    return
  }
  noteOwed(region, record.owed)
  const { bodies } = region
  const index = bodies.indexOf(id)
  const trace = traceOf(region, index, null, 0)
  const from = bodies.count
  const result = emitDust(region, index, bodies.vx[index], bodies.vy[index], record.owed, DUST_CAP.ejectaSpeed)
  if (trace !== null) {
    traceEjecta(region, trace, from, result.emittedMass, 0)
    takeMetal(region, index, result.emittedMass, trace.src)
  }
  bodies.mass[index] -= result.emittedMass
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  record.owed = result.remnantMass
  if (record.owed < DUST_CAP.ejectaMinMass) {
    const p = primaryOf(record)
    setMassAt(record, p, massAt(record, p) + record.owed)
    record.owed = 0
  }
}

function typeIa(region: Region, id: number, record: PairRecord): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  const p = primaryOf(record)
  const w = p === 0 ? 1 : 0
  const dwarfMass = massAt(record, w)
  const survivorMass = massAt(record, p)
  const core = record.core
  const kick = kickOf(region.seed, id, PAIR.runawayKick)
  const bulkVx = bodies.vx[index] - (survivorMass / dwarfMass) * kick.kx
  const bulkVy = bodies.vy[index] - (survivorMass / dwarfMass) * kick.ky
  const x = bodies.x[index]
  const y = bodies.y[index]
  const regime = record.regime
  const trace = traceOf(region, index, 'ia', 0)
  const from = bodies.count
  const launched = windOff(region, dwarfMass)
  const result = withStream(region, () =>
    emitEjecta(
      region,
      x,
      y,
      bulkVx,
      bulkVy,
      launched,
      PAIR.typeIaSpeedFactor * STELLAR.supernovaSpeed,
      bodies.radius[index] + PAIR.ejectaClearance,
    ),
  )
  const owedAfter = record.owed + result.remnantMass
  const gone = result.emittedMass + (dwarfMass - launched)
  pairDeathMetals(region, trace, index, from, gone, dwarfMass - launched)
  bodies.mass[index] -= gone
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  bodies.vx[index] += (kick.kx * survivorMass * gone) / (dwarfMass * (survivorMass + owedAfter))
  bodies.vy[index] += (kick.ky * survivorMass * gone) / (dwarfMass * (survivorMass + owedAfter))
  record.owed = owedAfter
  record.mA = survivorMass
  record.mB = 0
  record.deadA = false
  record.deadB = true
  record.stage = 'single'
  record.core = 0
  flagGiant(bodies, index, fuelOf(region, id))
  markScorched(region, id, region.time)
  noteOwed(region, record.owed)
  noteBinaryCount(region, 'typeIa')
  noteBinaryCount(region, 'pairBreaks')
  noteBinaryCount(region, 'runaways')
  region.events.emit('typeIa', { id, x, y, core })
  region.events.emit('pairBroken', { id, x, y, cause: 'typeIa', regime, lost: w })
}

function nova(region: Region, id: number, record: PairRecord, p: 0 | 1, w: 0 | 1, shell: number): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  const retained = record.core >= BINARY.novaEtaCore ? BINARY.novaEta * shell : 0
  record.core += retained
  setMassAt(record, w, record.core)
  setMassAt(record, p, massAt(record, p) + (shell - retained))
  record.novae++
  noteNova(region)
  noteBinaryCount(region, 'novae')
  region.events.emit('nova', { id, sysId: id, x: bodies.x[index], y: bodies.y[index], count: record.novae, core: record.core })
}

function transfer(record: PairRecord, p: 0 | 1, w: 0 | 1, dt: number): void {
  const donor = massAt(record, p)
  const dm = Math.min(BINARY.mdot * dt, donor - PAIR.donorMin)
  if (dm > 0) {
    setMassAt(record, p, donor - dm)
    setMassAt(record, w, massAt(record, w) + dm)
  }
}

function evolvePair(region: Region, id: number, record: PairRecord, dt: number): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  if (index < 0 || bodies.kind[index] !== Kind.Star) {
    dropPairRecord(region, id)
    return
  }
  const p = primaryOf(record)
  const w = p === 0 ? 1 : 0
  const fuel = fuelOf(region, id)
  const primaryMass = massAt(record, p)

  if (record.stage === 'pair' && record.regime === 'close' && record.a === record.a0) {
    spiralIn(region, id, record, recordOf(region, id)?.bornAt)
  }

  if (record.stage === 'pair' && giantEngulfX(primaryMass, fuel, STELLAR.giantFrom) >= record.a * (1 - record.e)) {
    record.stage = 'commonEnvelope'
    record.a = Math.min(record.a, Math.max(PAIR.ceShrink * record.a, PAIR.ceContact))
    noteBinaryCount(region, 'commonEnvelopes')
  }
  if (record.stage === 'wdStar' && giantEngulfX(primaryMass, fuel, STELLAR.giantFrom) >= rocheLobe(record.a, primaryMass, massAt(record, w))) {
    record.stage = 'accreting'
    noteBinaryCount(region, 'accretionStarts')
  }
  if (record.stage === 'accreting' || record.stage === 'wdStar') {
    if (record.core >= BINARY.chandra) {
      typeIa(region, id, record)
      return
    }
  }
  if (record.stage === 'accreting') {
    transfer(record, p, w, dt)
    const shell = massAt(record, w) - record.core
    if (shell > 0 && shell >= novaThreshold(record.core)) {
      nova(region, id, record, p, w, shell)
    }
  }
  drainOwed(region, id, record)
  if (record.stage === 'single' && record.owed === 0) {
    dropPairRecord(region, id)
  }
}

const evolveSystem: System = {
  id: 'binaries.evolve',
  phase: 'post',
  order: 26,
  rateHz: PAIR.evolveHz,
  update(region: Region, dt: number): void {
    for (const [id, record] of region.component<PairRecord>(BINARY_COMPONENT).entries()) {
      evolvePair(region, id, record, dt)
    }
  },
}

export const binariesFeature: Feature = defineFeature({
  id: 'binaries',
  components: [BINARY_COMPONENT],
  systems: [evolveSystem],
  init(region: Region): void {
    region.events.on('starBorn', (event) => {
      noteBorn(region, event.id, event.mass)
    })
  },
})
