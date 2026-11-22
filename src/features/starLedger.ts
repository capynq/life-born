import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'
import type { Regime } from '../systems/binary'
import { addBirthMass, emptyBirthMassHist, type BirthMassHist } from './birthMasses'

export type BirthPath = 'pairs' | 'accretion' | 'sweep' | 'grid' | 'jeans' | 'remnant' | 'disc'
export type DeathEnd = 'whiteDwarf' | 'neutronStar' | 'blackHole'
export type ImpactSource = 'comet' | 'planet' | 'rockyDust'

export interface ImpactTally {
  count: number
  mass: number
}

export type ImpactFeed = Record<ImpactSource, ImpactTally>

export interface BirthCounts {
  pairs: number
  accretion: number
  sweep: number
  grid: number
  jeans: number
  remnant: number
  disc?: number
}

export interface DeathSite {
  t: number
  x: number
  y: number
}

const REIGNITION_RADIUS = 20
const REIGNITION_WINDOW = 30

export interface StarLedger {
  starStarRemovals: number
  blackHoleAbsorbed: number
  blackHoleAbsorbedMass: number
  otherRemovals: number
  remnantStars: number
  assembledStars: number
  assembledDustParcels: number
  assembledDustMass: number
  holeFormations: number
  holeFormedMass: number
  holeSwallowedDust: number
  holeSwallowedDustMass: number
  holeSwallowedOther: number
  holeSwallowedOtherMass: number
  holeMerges: number
  holeMergedMass: number
  holeOutflowParcels: number
  holeOutflowMass: number
  stellarHoles: number
  stellarHoleMass: number
  deathWhiteDwarf: number
  deathNeutronStar: number
  deathBlackHole: number
  deathEjectaMass: number
  deathJoinedMass: number
  deathRemnantMass: number
  supernovae: number
  firstSupernovaTime: number
  reignitions: number
  deathSites: DeathSite[]
  births: BirthCounts
  birthMassHist?: BirthMassHist
  /* Only in a save from before the histogram: folded into birthMassHist the first time it is read. */
  birthMasses?: number[]
  remnantRemovals: RemnantRemovals
  remnantRemovalAges: number[]
  starExits: StarExitRecord[]
  impactFeed: ImpactFeed
  binaries?: BinaryCounters
}

export interface BinaryCounters {
  born: number
  bornByRegime: Record<Regime, number>
  bornByMass: number[]
  commonEnvelopes: number
  accretionStarts: number
  wdDeaths: number
  pairBreaks: number
  typeIa: number
  runaways: number
  novae: number
  firstNovaTime: number
  owedPeak: number
}

export type BinaryCountKey = 'commonEnvelopes' | 'accretionStarts' | 'wdDeaths' | 'pairBreaks' | 'typeIa' | 'runaways' | 'novae'

const MASS_BIN_EDGES = [4, 8, 19] as const

export interface RemnantRemovals {
  star: number
  blackHole: number
  remnant: number
  other: number
}

export type StarExit = 'starStar' | 'blackHole' | 'absorbed' | 'oldAge'

export interface StarExitRecord {
  id: number
  cause: StarExit
  age: number
  mass: number
}

export function starLedger(region: Region): StarLedger {
  return region.state<StarLedger>('starLedger', () => ({
    starStarRemovals: 0,
    blackHoleAbsorbed: 0,
    blackHoleAbsorbedMass: 0,
    otherRemovals: 0,
    remnantStars: 0,
    assembledStars: 0,
    assembledDustParcels: 0,
    assembledDustMass: 0,
    holeFormations: 0,
    holeFormedMass: 0,
    holeSwallowedDust: 0,
    holeSwallowedDustMass: 0,
    holeSwallowedOther: 0,
    holeSwallowedOtherMass: 0,
    holeMerges: 0,
    holeMergedMass: 0,
    holeOutflowParcels: 0,
    holeOutflowMass: 0,
    stellarHoles: 0,
    stellarHoleMass: 0,
    deathWhiteDwarf: 0,
    deathNeutronStar: 0,
    deathBlackHole: 0,
    deathEjectaMass: 0,
    deathJoinedMass: 0,
    deathRemnantMass: 0,
    supernovae: 0,
    firstSupernovaTime: -1,
    reignitions: 0,
    deathSites: [],
    births: { pairs: 0, accretion: 0, sweep: 0, grid: 0, jeans: 0, remnant: 0 },
    remnantRemovals: { star: 0, blackHole: 0, remnant: 0, other: 0 },
    remnantRemovalAges: [],
    starExits: [],
    impactFeed: { comet: { count: 0, mass: 0 }, planet: { count: 0, mass: 0 }, rockyDust: { count: 0, mass: 0 } },
  }))
}

export function birthMassHistOf(ledger: StarLedger): BirthMassHist {
  if (ledger.birthMassHist === undefined) {
    ledger.birthMassHist = emptyBirthMassHist()
  }
  if (ledger.birthMasses !== undefined) {
    for (const mass of ledger.birthMasses) {
      addBirthMass(ledger.birthMassHist, mass)
    }
    delete ledger.birthMasses
  }
  return ledger.birthMassHist
}

export function binaryCounters(region: Region): BinaryCounters {
  const ledger = starLedger(region)
  if (ledger.binaries === undefined) {
    ledger.binaries = {
      born: 0,
      bornByRegime: { close: 0, mid: 0, wide: 0 },
      bornByMass: [0, 0, 0, 0],
      commonEnvelopes: 0,
      accretionStarts: 0,
      wdDeaths: 0,
      pairBreaks: 0,
      typeIa: 0,
      runaways: 0,
      novae: 0,
      firstNovaTime: -1,
      owedPeak: 0,
    }
  }
  return ledger.binaries
}

export function noteBinaryBorn(region: Region, regime: Regime, mass: number): void {
  const counters = binaryCounters(region)
  counters.born++
  counters.bornByRegime[regime]++
  const bin = MASS_BIN_EDGES.findIndex((edge) => mass < edge)
  counters.bornByMass[bin < 0 ? MASS_BIN_EDGES.length : bin]++
}

export function noteBinaryCount(region: Region, key: BinaryCountKey): void {
  binaryCounters(region)[key]++
}

export function noteNova(region: Region): void {
  const counters = binaryCounters(region)
  counters.novae++
  if (counters.firstNovaTime < 0) {
    counters.firstNovaTime = region.epochTime()
  }
}

export function noteOwed(region: Region, owed: number): void {
  const counters = binaryCounters(region)
  counters.owedPeak = Math.max(counters.owedPeak, owed)
}

export function noteStarExit(region: Region, id: number, cause: StarExit, age: number, mass: number): void {
  starLedger(region).starExits.push({ id, cause, age, mass })
}

export function cloneLedger(region: Region): StarLedger {
  return structuredClone(starLedger(region))
}

export function noteAssembledStar(region: Region, dustParcels: number, dustMass: number): void {
  const ledger = starLedger(region)
  ledger.assembledStars++
  ledger.assembledDustParcels += dustParcels
  ledger.assembledDustMass += dustMass
}

export function noteStarStarCollision(region: Region): void {
  starLedger(region).starStarRemovals += 2
}

export function noteAbsorbed(region: Region, keepKind: number, victimKind: number, mass: number): void {
  const ledger = starLedger(region)
  if (keepKind !== Kind.BlackHole) {
    if (victimKind === Kind.Star) {
      ledger.otherRemovals++
    }
    return
  }
  if (victimKind === Kind.Star) {
    ledger.blackHoleAbsorbed++
    ledger.blackHoleAbsorbedMass += mass
  } else if (victimKind === Kind.Dust) {
    ledger.holeSwallowedDust++
    ledger.holeSwallowedDustMass += mass
  } else if (victimKind === Kind.BlackHole) {
    ledger.holeMerges++
    ledger.holeMergedMass += mass
  } else {
    ledger.holeSwallowedOther++
    ledger.holeSwallowedOtherMass += mass
  }
}

export function noteImpactFeed(region: Region, source: ImpactSource, mass: number): void {
  const tally = starLedger(region).impactFeed[source]
  tally.count++
  tally.mass += mass
}

export function noteRemnantRemoved(region: Region, keepKind: number, age: number): void {
  const ledger = starLedger(region)
  const removals = ledger.remnantRemovals
  if (keepKind === Kind.Star) {
    removals.star++
  } else if (keepKind === Kind.BlackHole) {
    removals.blackHole++
  } else if (keepKind === Kind.WhiteDwarf || keepKind === Kind.NeutronStar) {
    removals.remnant++
  } else {
    removals.other++
  }
  ledger.remnantRemovalAges.push(age)
}

export function noteOutflow(region: Region, parcels: number, mass: number): void {
  const ledger = starLedger(region)
  ledger.holeOutflowParcels += parcels
  ledger.holeOutflowMass += mass
}

export function noteHoleFormed(region: Region, mass: number): void {
  const ledger = starLedger(region)
  ledger.holeFormations++
  ledger.holeFormedMass += mass
}

export function noteStellarHole(region: Region, mass: number): void {
  const ledger = starLedger(region)
  ledger.stellarHoles++
  ledger.stellarHoleMass += mass
}

export function noteDeath(
  region: Region,
  x: number,
  y: number,
  end: DeathEnd,
  ejectaMass: number,
  joinedMass: number,
  remnantMass: number,
): void {
  const ledger = starLedger(region)
  if (end === 'whiteDwarf') {
    ledger.deathWhiteDwarf++
  } else if (end === 'neutronStar') {
    ledger.deathNeutronStar++
  } else {
    ledger.deathBlackHole++
  }
  if (end !== 'whiteDwarf') {
    ledger.supernovae++
    if (ledger.firstSupernovaTime < 0) {
      ledger.firstSupernovaTime = region.epochTime()
    }
  }
  ledger.deathEjectaMass += ejectaMass
  ledger.deathJoinedMass += joinedMass
  ledger.deathRemnantMass += remnantMass
  pruneDeathSites(ledger, region.epochTime())
  ledger.deathSites.push({ t: region.epochTime(), x, y })
}

function pruneDeathSites(ledger: StarLedger, now: number): void {
  ledger.deathSites = ledger.deathSites.filter((site) => now - site.t <= REIGNITION_WINDOW)
}

export function noteBirth(region: Region, path: BirthPath, mass: number, x: number, y: number): void {
  const ledger = starLedger(region)
  ledger.births[path] = (ledger.births[path] ?? 0) + 1
  addBirthMass(birthMassHistOf(ledger), mass)
  if (ledger.deathSites.length === 0) {
    return
  }
  pruneDeathSites(ledger, region.epochTime())
  if (ledger.deathSites.some((site) => Math.hypot(site.x - x, site.y - y) < REIGNITION_RADIUS)) {
    ledger.reignitions++
  }
}

export function noteRemnantStar(region: Region, mass: number, x: number, y: number): void {
  starLedger(region).remnantStars++
  noteBirth(region, 'remnant', mass, x, y)
}
