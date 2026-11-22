import { STELLAR } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Flag, Kind, radiusFor } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { emitEjecta } from './dustCap'
import { galaxyA } from './galaxyA'
import { noteBinaryCount, noteDeath, noteStarExit, noteStellarHole, type DeathEnd } from './starLedger'
import { remnantLedger, ventToHalo, windOff } from './remnantLimits'
import { fuelOf, FUEL_COMPONENT, setFuel } from './stellarFuel'
import { captureHost, noteStarDeath, retireSystem, type HostState } from './planetSystems'
import { carry, deathTrace, pairDeathMetals, setMetal, takeMetal, traceEjecta, type Trace } from './metals'
import { progenitorOmega, seedRemnantSpin } from './stellarSpin'
import {
  envelopeSpeed,
  flagGiant,
  handOverFuel,
  isDeadAt,
  kickOf,
  massAt,
  pairRecordOf,
  PAIR,
  primaryOf,
  setDeadAt,
  setMassAt,
  withStream,
  type PairRecord,
} from './binaries'

declare module '../engine/events' {
  interface EventMap {
    starDied: {
      id: number
      x: number
      y: number
      mass: number
      end: DeathEnd
      remnantId: number
      ejectaMass: number
      supernova: boolean
      pair?: boolean
      which?: 0 | 1
    }
  }
}

const EJECTA_CLEARANCE = 1

interface Outcome {
  end: DeathEnd
  kind: Kind
  remnantMass: number
  speed: number
}

export function lifetimeOf(mass: number): number {
  return Math.max(STELLAR.minLifetime, STELLAR.tauRef * Math.pow(mass / STELLAR.massRef, -STELLAR.exponent))
}

export function outcomeOf(mass: number): Outcome {
  if (mass < STELLAR.wdMax) {
    return {
      end: 'whiteDwarf',
      kind: Kind.WhiteDwarf,
      remnantMass: Math.min(mass, STELLAR.wdLimit, STELLAR.wdBase + STELLAR.wdSlope * mass),
      speed: STELLAR.nebulaSpeed,
    }
  }
  if (mass < STELLAR.nsMax) {
    return { end: 'neutronStar', kind: Kind.NeutronStar, remnantMass: STELLAR.nsMass, speed: STELLAR.supernovaSpeed }
  }
  return { end: 'blackHole', kind: Kind.BlackHole, remnantMass: STELLAR.bhFraction * mass, speed: STELLAR.supernovaSpeed }
}

export interface EnvelopeLedger {
  deaths: number
  zeroHeadroom: number
  emitted: number
  deposited: number
  kept: number
}

export function envelopeLedgerOf(region: Region): EnvelopeLedger {
  return region.state<EnvelopeLedger>('envelopeLedger', () => ({ deaths: 0, zeroHeadroom: 0, emitted: 0, deposited: 0, kept: 0 }))
}

function depositOnto(region: Region, centre: number, amount: number, vx: number, vy: number, trace: Trace | null): number {
  const { bodies } = region
  const cx = bodies.x[centre]
  const cy = bodies.y[centre]
  const clear = STELLAR.envelopeDepositClear * bodies.radius[centre]
  const candidates: { i: number; d: number }[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    const d = Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy)
    if (d >= clear && d <= STELLAR.envelopeDepositReach) {
      candidates.push({ i, d })
    }
  }
  if (candidates.length === 0) {
    return 0
  }
  candidates.sort((a, b) => a.d - b.d || bodies.id[a.i] - bodies.id[b.i])
  const chosen = candidates.slice(0, STELLAR.envelopeDepositCount)
  let total = 0
  for (const { i } of chosen) {
    total += bodies.mass[i]
  }
  for (const { i } of chosen) {
    const m = bodies.mass[i]
    const dm = (amount * m) / total
    const next = m + dm
    bodies.vx[i] = (m * bodies.vx[i] + dm * vx) / next
    bodies.vy[i] = (m * bodies.vy[i] + dm * vy) / next
    bodies.mass[i] = next
    bodies.radius[i] = radiusFor(Kind.Dust, next)
    carry(region, i, dm, trace?.ej)
  }
  region.markAccelDirty()
  return amount
}

export const ENVELOPE_ESCAPES_ID = 'envelopeEscapes'

export function envelopeEscapesOn(region: Region): boolean {
  return Object.hasOwn(region.featureState, ENVELOPE_ESCAPES_ID) ? region.featureState[ENVELOPE_ESCAPES_ID] === true : STELLAR.envelopeEscapes
}

function settleEnvelope(region: Region, centre: number, leftover: number, vx: number, vy: number, emitted: number, trace: Trace | null): number {
  const ledger = envelopeLedgerOf(region)
  ledger.deaths++
  if (emitted === 0 && leftover > 0) {
    ledger.zeroHeadroom++
  }
  const deposited = envelopeEscapesOn(region) && leftover > 0 ? depositOnto(region, centre, leftover, vx, vy, trace) : 0
  const kept = leftover - deposited
  ledger.emitted += emitted
  ledger.deposited += deposited
  ledger.kept += kept
  return kept
}

/* The part of a pair's settled envelope taken off the pair body. The cosmos box takes all of it. The legacy universe keeps its old rule, which leaves the deposit on the body too, so its pinned results stay bit-identical. */
function depositTaken(region: Region, settled: number): number {
  return region.cosmic !== null ? settled : 0
}

function launchSpeed(region: Region, reach: number, dyingMass: number, speed: number): number {
  if (!envelopeEscapesOn(region)) {
    return speed
  }
  return Math.max(speed, STELLAR.envelopeEscapeFactor * Math.sqrt((2 * region.config.G * dyingMass) / reach))
}

function collapse(region: Region, id: number): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  if (index < 0 || bodies.kind[index] !== Kind.Star) {
    return
  }
  const mass = bodies.mass[index]
  const x = bodies.x[index]
  const y = bodies.y[index]
  const vx = bodies.vx[index]
  const vy = bodies.vy[index]
  const outcome = outcomeOf(mass)
  const trace = deathTrace(region, index, outcome.kind, mass)

  const host = captureHost(region, index)
  noteStarExit(region, id, 'oldAge', bodies.age[index], mass)
  const progenitor = progenitorOmega(region, index, mass)
  region.removeBody(index)
  const remnantId = region.addBody({ kind: outcome.kind, x, y, vx, vy, mass: outcome.remnantMass })
  const reach = radiusFor(outcome.kind, outcome.remnantMass) + EJECTA_CLEARANCE
  if (trace !== null) {
    setMetal(region, bodies.indexOf(remnantId), outcome.remnantMass, trace.src)
  }
  const from = bodies.count
  const launched = windOff(region, mass - outcome.remnantMass)
  const ejecta = emitEjecta(
    region,
    x,
    y,
    vx,
    vy,
    launched,
    launchSpeed(region, reach, mass, outcome.speed),
    reach,
    undefined,
    envelopeEscapesOn(region),
  )
  traceEjecta(region, trace, from, mass - outcome.remnantMass, mass - outcome.remnantMass - launched)

  const remnant = bodies.indexOf(remnantId)
  const leftover = settleEnvelope(region, remnant, ejecta.remnantMass, vx, vy, ejecta.emittedMass, trace)
  if (galaxyA(region) && outcome.kind !== Kind.BlackHole) {
    ventToHalo(region, x, y, leftover, trace?.ej)
    remnantLedger(region).birthVented += leftover
  } else {
    bodies.mass[remnant] += leftover
    carry(region, remnant, leftover, trace?.ej)
  }
  bodies.radius[remnant] = radiusFor(outcome.kind, bodies.mass[remnant])
  bodies.seed[remnant] = hash32(region.seed, remnantId)
  seedRemnantSpin(region, remnantId, progenitor)
  region.markAccelDirty()
  noteStarDeath(region, host, remnantId, outcome.kind)

  const remnantMass = bodies.mass[remnant]
  if (outcome.kind === Kind.BlackHole) {
    noteStellarHole(region, remnantMass)
  }
  noteDeath(region, x, y, outcome.end, ejecta.emittedMass, leftover, remnantMass)
  region.events.emit('starDied', {
    id,
    x,
    y,
    mass,
    end: outcome.end,
    remnantId,
    ejectaMass: ejecta.emittedMass,
    supernova: outcome.end !== 'whiteDwarf',
  })
}

interface PairDeath {
  id: number
  which: 0 | 1
}

function pairComponentDeath(region: Region, id: number, which: 0 | 1): void {
  const record = pairRecordOf(region, id)
  if (record === undefined) {
    collapse(region, id)
    return
  }
  const other = which === 0 ? 1 : 0
  if (record.stage === 'single' || isDeadAt(record, other)) {
    collapse(region, id)
    return
  }
  const { bodies } = region
  const index = bodies.indexOf(id)
  const dying = massAt(record, which)
  const outcome = outcomeOf(dying)
  const host: HostState = { ...captureHost(region, index), mass: dying }
  if (dying >= STELLAR.wdMax) {
    pairSupernova(region, id, record, which, outcome, host)
  } else {
    pairWhiteDwarf(region, id, record, which, outcome, host)
  }
}

function pairSupernova(region: Region, id: number, record: PairRecord, which: 0 | 1, outcome: Outcome, host: HostState): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  const other = which === 0 ? 1 : 0
  const dying = massAt(record, which)
  const survivor = massAt(record, other)
  const x = bodies.x[index]
  const y = bodies.y[index]
  const vx = bodies.vx[index]
  const vy = bodies.vy[index]
  const reach = radiusFor(outcome.kind, outcome.remnantMass) + EJECTA_CLEARANCE
  const trace = deathTrace(region, index, outcome.kind, dying)
  const from = bodies.count
  const launched = windOff(region, dying - outcome.remnantMass)
  const blown = dying - outcome.remnantMass - launched
  const ejecta = withStream(region, () =>
    emitEjecta(
      region,
      x,
      y,
      vx,
      vy,
      launched,
      launchSpeed(region, reach, dying, outcome.speed),
      reach,
      undefined,
      envelopeEscapesOn(region),
    ),
  )
  const kick = kickOf(region.seed, id, PAIR.runawayKick)
  const ux = kick.kx / PAIR.runawayKick
  const uy = kick.ky / PAIR.runawayKick
  const leftover = settleEnvelope(region, index, ejecta.remnantMass, vx, vy, ejecta.emittedMass, trace)
  const settled = ejecta.remnantMass - leftover
  const deposited = depositTaken(region, settled)
  pairDeathMetals(region, trace, index, from, ejecta.emittedMass + settled + blown, blown)
  const owedAfter = record.owed + leftover
  const bodyMass = survivor + owedAfter
  const separation = radiusFor(Kind.Star, bodyMass) + radiusFor(outcome.kind, outcome.remnantMass) + PAIR.ejectaClearance
  const span = bodyMass + outcome.remnantMass
  const progenitor = progenitorOmega(region, index, dying)
  const remnantId = region.addBody({
    kind: outcome.kind,
    x: x + (ux * bodyMass * separation) / span,
    y: y + (uy * bodyMass * separation) / span,
    vx: vx - (survivor / outcome.remnantMass) * kick.kx,
    vy: vy - (survivor / outcome.remnantMass) * kick.ky,
    mass: outcome.remnantMass,
  })
  bodies.seed[bodies.indexOf(remnantId)] = hash32(region.seed, remnantId)
  seedRemnantSpin(region, remnantId, progenitor)
  if (trace !== null) {
    setMetal(region, bodies.indexOf(remnantId), outcome.remnantMass, trace.src)
    takeMetal(region, index, outcome.remnantMass, trace.src)
  }
  bodies.mass[index] -= outcome.remnantMass + ejecta.emittedMass + deposited + blown
  bodies.x[index] = x - (ux * outcome.remnantMass * separation) / span
  bodies.y[index] = y - (uy * outcome.remnantMass * separation) / span
  bodies.vx[index] += (kick.kx * survivor) / bodyMass
  bodies.vy[index] += (kick.ky * survivor) / bodyMass
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  if (other === 1) {
    handOverFuel(region, id, record)
  }
  record.mA = survivor
  record.mB = 0
  record.deadA = false
  record.deadB = true
  record.owed = owedAfter
  record.stage = 'single'
  region.markAccelDirty()
  noteStarDeath(region, host, remnantId, outcome.kind)
  retireSystem(region, id)
  noteDeath(region, x, y, outcome.end, ejecta.emittedMass, leftover, outcome.remnantMass)
  if (outcome.kind === Kind.BlackHole) {
    noteStellarHole(region, outcome.remnantMass)
  }
  noteBinaryCount(region, 'pairBreaks')
  noteBinaryCount(region, 'runaways')
  region.events.emit('starDied', {
    id,
    x,
    y,
    mass: dying,
    end: outcome.end,
    remnantId,
    ejectaMass: ejecta.emittedMass,
    supernova: true,
    pair: true,
    which,
  })
  region.events.emit('pairBroken', { id, x, y, cause: 'supernova', regime: record.regime, lost: which })
}

function pairWhiteDwarf(region: Region, id: number, record: PairRecord, which: 0 | 1, outcome: Outcome, host: HostState): void {
  const { bodies } = region
  const index = bodies.indexOf(id)
  const dying = massAt(record, which)
  const core = outcome.remnantMass
  const x = bodies.x[index]
  const y = bodies.y[index]
  const trace = deathTrace(region, index, Kind.WhiteDwarf, dying)
  const from = bodies.count
  const ejecta = withStream(region, () =>
    emitEjecta(
      region,
      x,
      y,
      bodies.vx[index],
      bodies.vy[index],
      dying - core,
      envelopeSpeed(bodies, index, dying, region.config.G),
      bodies.radius[index] + EJECTA_CLEARANCE,
      undefined,
      envelopeEscapesOn(region),
    ),
  )
  bodies.mass[index] -= ejecta.emittedMass
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  const leftover = settleEnvelope(region, index, ejecta.remnantMass, bodies.vx[index], bodies.vy[index], ejecta.emittedMass, trace)
  const settled = ejecta.remnantMass - leftover
  const deposited = depositTaken(region, settled)
  pairDeathMetals(region, trace, index, from, ejecta.emittedMass + settled, 0)
  if (deposited > 0) {
    bodies.mass[index] -= deposited
    bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  }
  record.owed += leftover
  setMassAt(record, which, core)
  setDeadAt(record, which, true)
  record.core = core
  if (which === 0) {
    handOverFuel(region, id, record)
  }
  record.stage = record.stage === 'commonEnvelope' ? 'accreting' : 'wdStar'
  if (record.stage === 'accreting') {
    noteBinaryCount(region, 'accretionStarts')
  }
  flagGiant(bodies, index, fuelOf(region, id))
  noteDeath(region, x, y, 'whiteDwarf', ejecta.emittedMass, leftover, core)
  noteStarDeath(region, host, id, Kind.WhiteDwarf)
  noteBinaryCount(region, 'wdDeaths')
  region.events.emit('starDied', {
    id,
    x,
    y,
    mass: dying,
    end: 'whiteDwarf',
    remnantId: id,
    ejectaMass: ejecta.emittedMass,
    supernova: false,
    pair: true,
    which,
  })
}

function ageComponents(region: Region, index: number, id: number, record: PairRecord, dt: number, deaths: PairDeath[]): void {
  const { bodies } = region
  const p = primaryOf(record)
  const fuel = fuelOf(region, id) + dt / lifetimeOf(massAt(record, p))
  setFuel(region, id, fuel)
  if (fuel >= STELLAR.giantFrom) {
    bodies.flags[index] |= Flag.Giant
  }
  if (fuel >= 1) {
    deaths.push({ id, which: p })
  }
  if (record.stage === 'pair' || record.stage === 'commonEnvelope') {
    const s = p === 0 ? 1 : 0
    record.fuelB += dt / lifetimeOf(massAt(record, s))
    if (record.fuelB >= 1) {
      deaths.push({ id, which: s })
    }
  }
}

const ageSystem: System = {
  id: 'stellarEvolution.age',
  phase: 'post',
  order: 25,
  rateHz: STELLAR.rateHz,
  update(region: Region, dt: number): void {
    const { bodies } = region
    const dying: number[] = []
    const pairDeaths: PairDeath[] = []
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.Star) {
        continue
      }
      const id = bodies.id[i]
      const record = pairRecordOf(region, id)
      if (record !== undefined) {
        ageComponents(region, i, id, record, dt, pairDeaths)
        continue
      }
      const fuel = fuelOf(region, id) + dt / lifetimeOf(bodies.mass[i])
      setFuel(region, id, fuel)
      if (fuel >= STELLAR.giantFrom) {
        bodies.flags[i] |= Flag.Giant
      }
      if (fuel >= 1) {
        dying.push(id)
      }
    }
    for (const id of dying) {
      collapse(region, id)
    }
    for (const death of pairDeaths) {
      pairComponentDeath(region, death.id, death.which)
    }
  },
}

export const stellarEvolutionFeature: Feature = defineFeature({
  id: 'stellarEvolution',
  dependsOn: ['dustCap'],
  components: [FUEL_COMPONENT],
  systems: [ageSystem],
})
