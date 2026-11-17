import type { Region } from '../engine/region'
import { Kind } from '../sim/bodies'

export type BirthPath = 'pairs' | 'accretion' | 'sweep' | 'grid' | 'jeans' | 'remnant'
export type DeathEnd = 'whiteDwarf' | 'neutronStar' | 'blackHole'

export interface BirthCounts {
  pairs: number
  accretion: number
  sweep: number
  grid: number
  jeans: number
  remnant: number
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
  birthMasses: number[]
  remnantRemovals: RemnantRemovals
  remnantRemovalAges: number[]
  starExits: StarExitRecord[]
}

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
    birthMasses: [],
    remnantRemovals: { star: 0, blackHole: 0, remnant: 0, other: 0 },
    remnantRemovalAges: [],
    starExits: [],
  }))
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
  ledger.births[path]++
  ledger.birthMasses.push(mass)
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
