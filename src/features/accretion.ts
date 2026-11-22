import { ACCRETION, BLACK_HOLE, DUST_CAP, GALAXY_A, STAR_GROWTH, TDE } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { InteractionHandler } from '../engine/interactions'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, radiusFor, type Bodies } from '../sim/bodies'
import { dampRelativeVelocity, mergeInto } from '../sim/merge'
import { hash32 } from '../sim/rng'
import { creditAccretion, type TidalFields } from './binaries'
import { galaxyA } from './galaxyA'
import { windOff } from './remnantLimits'
import { blackHoleJetSystem, capActive, noteBodyAbsorbed, noteEaten, refusesMeal, sourceOf, ventSurplus } from './blackHoleJets'
import { emitEjecta, noteStarCollision, remnantKindFor, spawnRemnant, type StarCollisionLog } from './dustCap'
import { noteAbsorbed, noteBirth, noteImpactFeed, noteRemnantRemoved, noteStarExit, noteStarStarCollision, type BirthPath, type ImpactSource } from './starLedger'
import { noteHoleMerge } from './smbh'
import { isRockyDust } from './rockyDust'
import { fuelOf, setFuel } from './stellarFuel'
import { noteMeal } from './stellarSpin'
import { noteLost, plainTrace, setMetal, traceEjecta } from './metals'
import { captureHost, captureRogues, guardRogues, noteAbsorption, noteStarStarMerger, passRogues, type HostState } from './planetSystems'

declare module '../engine/events' {
  interface EventMap {
    starBorn: { id: number; x: number; y: number; mass: number }
    blackHoleCapture: { holeId: number; starId: number; x: number; y: number; mass: number } & TidalFields
    compactAbsorbed: { keepId: number; lostId: number; keepKind: number; lostKind: number; x: number; y: number; mass: number }
  }
}

export function isFreshDust(bodies: Bodies, index: number): boolean {
  return bodies.kind[index] === Kind.Dust && bodies.age[index] < ACCRETION.freshAge
}

export function isSettledDust(bodies: Bodies, index: number): boolean {
  return bodies.kind[index] === Kind.Dust && bodies.age[index] >= ACCRETION.freshAge
}

export const STAR_GROWTH_ID = 'starGrowth'

export function impactSource(bodies: Bodies, victim: number): ImpactSource | undefined {
  const victimKind = bodies.kind[victim]
  if (victimKind === Kind.Comet) {
    return 'comet'
  }
  if (victimKind === Kind.Planet) {
    return 'planet'
  }
  if (victimKind === Kind.Dust && isRockyDust(bodies.id[victim])) {
    return 'rockyDust'
  }
  return undefined
}

export function growthHeld(region: Region, keep: number, victim: number): boolean {
  const { bodies } = region
  const victimKind = bodies.kind[victim]
  if (victimKind !== Kind.Dust && victimKind !== Kind.Comet && victimKind !== Kind.Planet) {
    return false
  }
  if (Object.hasOwn(region.featureState, STAR_GROWTH_ID) && impactSource(bodies, victim) !== undefined) {
    return false
  }
  const keepKind = bodies.kind[keep]
  if (keepKind === Kind.Star) {
    return Object.hasOwn(region.featureState, STAR_GROWTH_ID) && bodies.age[keep] > STAR_GROWTH.protostarAge
  }
  if (keepKind === Kind.WhiteDwarf || keepKind === Kind.NeutronStar) {
    return !(galaxyA(region) ? GALAXY_A.compactAccretes : STAR_GROWTH.compactAccretes)
  }
  return false
}

function isCompact(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar
}

function isAbsorbedCompact(region: Region, victimKind: number): boolean {
  if (victimKind === Kind.WhiteDwarf || victimKind === Kind.NeutronStar) {
    return true
  }
  return victimKind === Kind.BlackHole && !capActive(region)
}

function absorb(region: Region, keep: number, victim: number): number {
  const { bodies } = region
  const keepId = bodies.id[keep]
  if (refusesMeal(region, keep, victim) || growthHeld(region, keep, victim)) {
    return keep
  }
  const tracked = capActive(region) && bodies.kind[keep] === Kind.BlackHole
  const source = tracked ? sourceOf(region, victim) : 'census'
  const meal = bodies.mass[victim]
  if (tracked && bodies.kind[victim] === Kind.Star) {
    noteEaten(region, keep, meal)
  }
  if (bodies.kind[keep] === Kind.BlackHole && bodies.kind[victim] === Kind.Star) {
    region.events.emit('blackHoleCapture', {
      holeId: keepId,
      starId: bodies.id[victim],
      x: bodies.x[victim],
      y: bodies.y[victim],
      mass: bodies.mass[victim],
      tidal: bodies.mass[keep] < TDE.hillsMass,
      angle: Math.atan2(bodies.vy[victim] - bodies.vy[keep], bodies.vx[victim] - bodies.vx[keep]),
    })
  }
  noteAbsorbed(region, bodies.kind[keep], bodies.kind[victim], bodies.mass[victim])
  const feed = isCompact(bodies.kind[keep]) ? impactSource(bodies, victim) : undefined
  if (feed !== undefined) {
    noteImpactFeed(region, feed, bodies.mass[victim])
  }
  if (bodies.kind[victim] === Kind.Star) {
    noteStarExit(
      region,
      bodies.id[victim],
      bodies.kind[keep] === Kind.BlackHole ? 'blackHole' : 'absorbed',
      bodies.age[victim],
      bodies.mass[victim],
    )
  }
  if (bodies.kind[victim] === Kind.WhiteDwarf || bodies.kind[victim] === Kind.NeutronStar) {
    noteRemnantRemoved(region, bodies.kind[keep], bodies.age[victim])
  }
  noteAbsorption(region, keep, victim)
  noteBodyAbsorbed(region, keepId, bodies.kind[keep], bodies.id[victim], bodies.kind[victim], bodies.mass[victim])
  if (bodies.kind[keep] === Kind.BlackHole && bodies.kind[victim] === Kind.BlackHole) {
    noteHoleMerge(region, keep, victim)
  }
  if (isAbsorbedCompact(region, bodies.kind[victim])) {
    region.events.emit('compactAbsorbed', {
      keepId,
      lostId: bodies.id[victim],
      keepKind: bodies.kind[keep],
      lostKind: bodies.kind[victim],
      x: bodies.x[victim],
      y: bodies.y[victim],
      mass: bodies.mass[victim],
    })
  }
  noteMeal(region, keep, victim)
  const keepMass = bodies.mass[keep]
  mergeInto(bodies, keep, victim)
  creditAccretion(region, keepId, bodies.mass[keep] - keepMass)
  region.removeBody(victim)
  ventSurplus(region, keepId, source, meal)
  return bodies.indexOf(keepId)
}

function iIsHeavier(bodies: Bodies, i: number, j: number): boolean {
  const mi = bodies.mass[i]
  const mj = bodies.mass[j]
  if (mi !== mj) {
    return mi > mj
  }
  return bodies.id[i] < bodies.id[j]
}

function mergeHeavier(region: Region, i: number, j: number): void {
  if (iIsHeavier(region.bodies, i, j)) {
    absorb(region, i, j)
  } else {
    absorb(region, j, i)
  }
}

const absorbFirst: InteractionHandler = (region, keep, victim) => {
  absorb(region, keep, victim)
}

const absorbUnlessFresh: InteractionHandler = (region, keep, victim) => {
  if (isFreshDust(region.bodies, victim)) {
    return
  }
  absorb(region, keep, victim)
}

function escapeSpeed(region: Region, i: number, j: number): number {
  const { bodies } = region
  return Math.sqrt((2 * region.config.G * (bodies.mass[i] + bodies.mass[j])) / (bodies.radius[i] + bodies.radius[j]))
}

function relativeSpeed(bodies: Bodies, i: number, j: number): number {
  return Math.hypot(bodies.vx[j] - bodies.vx[i], bodies.vy[j] - bodies.vy[i])
}

function blackHoleCapture(inner: InteractionHandler): InteractionHandler {
  return (region, hole, other) => {
    const { bodies } = region
    const { radiusScale, absorbStick } = BLACK_HOLE
    if (Math.hypot(bodies.x[other] - bodies.x[hole], bodies.y[other] - bodies.y[hole]) > radiusScale * (bodies.radius[hole] + bodies.radius[other])) {
      return
    }
    if (Number.isFinite(absorbStick) && relativeSpeed(bodies, hole, other) >= absorbStick * escapeSpeed(region, hole, other)) {
      return
    }
    inner(region, hole, other)
  }
}

function shouldIgnite(bodies: Bodies, index: number): boolean {
  return bodies.kind[index] === Kind.Dust && bodies.mass[index] >= ACCRETION.starMass
}

export function ignite(region: Region, index: number, path: BirthPath): void {
  const { bodies } = region
  const id = bodies.id[index]
  bodies.kind[index] = Kind.Star
  bodies.age[index] = 0
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  bodies.seed[index] = hash32(region.seed, id)
  setFuel(region, id, 0)
  noteBirth(region, path, bodies.mass[index], bodies.x[index], bodies.y[index])
  region.events.emit('starBorn', { id, x: bodies.x[index], y: bodies.y[index], mass: bodies.mass[index] })
}

const dustPair: InteractionHandler = (region, i, j) => {
  const { bodies } = region
  if (isFreshDust(bodies, i) || isFreshDust(bodies, j) || relativeSpeed(bodies, i, j) >= ACCRETION.stick * escapeSpeed(region, i, j)) {
    dampRelativeVelocity(bodies, i, j, ACCRETION.damp)
    return
  }
  const survivor = iIsHeavier(bodies, i, j) ? absorb(region, i, j) : absorb(region, j, i)
  if (shouldIgnite(region.bodies, survivor)) {
    ignite(region, survivor, 'accretion')
  }
}

const starDust: InteractionHandler = (region, star, dust) => {
  const { bodies } = region
  if (isFreshDust(bodies, dust)) {
    return
  }
  if (relativeSpeed(bodies, star, dust) >= ACCRETION.starStick * escapeSpeed(region, star, dust)) {
    return
  }
  absorb(region, star, dust)
}

export function settleFactor(age: number): number {
  if (age <= ACCRETION.settleStart) {
    return 1
  }
  if (age >= ACCRETION.settleEnd) {
    return ACCRETION.oldHitFactor
  }
  const t = (age - ACCRETION.settleStart) / (ACCRETION.settleEnd - ACCRETION.settleStart)
  const s = t * t * (3 - 2 * t)
  return 1 + (ACCRETION.oldHitFactor - 1) * s
}

export function starContactScale(ageA: number, ageB: number): number {
  return ACCRETION.starHitScale * Math.sqrt(settleFactor(ageA) * settleFactor(ageB))
}

function starCollisionLog(region: Region, i: number, j: number, x: number, y: number): StarCollisionLog {
  const { bodies } = region
  let holeDistance = Infinity
  for (let k = 0; k < bodies.count; k++) {
    if (bodies.kind[k] === Kind.BlackHole) {
      holeDistance = Math.min(holeDistance, Math.hypot(bodies.x[k] - x, bodies.y[k] - y))
    }
  }
  return {
    youngAge: Math.min(bodies.age[i], bodies.age[j]),
    oldAge: Math.max(bodies.age[i], bodies.age[j]),
    speedRatio: relativeSpeed(bodies, i, j) / escapeSpeed(region, i, j),
    holeDistance,
  }
}

const starStar: InteractionHandler = (region, i, j) => {
  const { bodies } = region
  const aId = bodies.id[i]
  const bId = bodies.id[j]
  if (Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i]) > starContactScale(bodies.age[i], bodies.age[j]) * (bodies.radius[i] + bodies.radius[j])) {
    return
  }
  if (galaxyA(region) && relativeSpeed(bodies, i, j) >= GALAXY_A.starPass * escapeSpeed(region, i, j)) {
    return
  }
  const mi = bodies.mass[i]
  const mj = bodies.mass[j]
  const total = mi + mj
  const x = (mi * bodies.x[i] + mj * bodies.x[j]) / total
  const y = (mi * bodies.y[i] + mj * bodies.y[j]) / total
  const vx = (mi * bodies.vx[i] + mj * bodies.vx[j]) / total
  const vy = (mi * bodies.vy[i] + mj * bodies.vy[j]) / total
  const fuel = (mi * fuelOf(region, bodies.id[i]) + mj * fuelOf(region, bodies.id[j])) / total
  const hostI = captureHost(region, i)
  const hostJ = captureHost(region, j)
  const heavy: HostState = mi >= mj ? hostI : hostJ
  const light: HostState = heavy === hostI ? hostJ : hostI
  const separation = bodies.radius[i] + bodies.radius[j]
  const ejectaSpeed = Math.max(DUST_CAP.ejectaSpeed, DUST_CAP.ejectaEscapeFactor * escapeSpeed(region, i, j))
  const log = starCollisionLog(region, i, j, x, y)
  const trace = plainTrace(region, bodies.metal[i] + bodies.metal[j], total)
  noteStarExit(region, bodies.id[i], 'starStar', bodies.age[i], mi)
  noteStarExit(region, bodies.id[j], 'starStar', bodies.age[j], mj)
  region.removeBody(Math.max(i, j))
  region.removeBody(Math.min(i, j))
  noteStarStarCollision(region)

  const formsHole = total >= BLACK_HOLE.formationMass
  const holeMass = formsHole ? total / 2 : 0
  const from = bodies.count
  const launched = windOff(region, total - holeMass)
  const ejecta = emitEjecta(region, x, y, vx, vy, launched, ejectaSpeed, separation)
  traceEjecta(region, trace, from, total - holeMass, total - holeMass - launched)
  const remnantMass = holeMass + ejecta.remnantMass
  const outcomeKind = formsHole ? Kind.BlackHole : remnantKindFor(remnantMass)
  const remnantId = spawnRemnant(region, x, y, vx, vy, remnantMass, outcomeKind, fuel)
  if (trace !== null && remnantId === null) {
    noteLost(region, remnantMass, trace.src)
  } else if (trace !== null && remnantId !== null) {
    setMetal(region, bodies.indexOf(remnantId), remnantMass, trace.src)
  }
  noteStarStarMerger(region, heavy, light, remnantId, outcomeKind)
  noteStarCollision(region)
  const remnantKind = remnantId === null ? -1 : bodies.kind[bodies.indexOf(remnantId)]
  region.events.emit('starCollision', { x, y, mass: total, ejecta: ejecta.emitted, remnantKind, aId, bId, heavyId: mi >= mj ? aId : bId, remnantId: remnantId ?? -1, ...log })
}

const igniteSystem: System = {
  id: 'accretion.ignite',
  phase: 'post',
  order: 20,
  update(region: Region): void {
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      if (shouldIgnite(bodies, i)) {
        ignite(region, i, 'sweep')
      }
    }
  },
}

const interactions: { a: number; b: number; handler: InteractionHandler }[] = [
  { a: Kind.Dust, b: Kind.Dust, handler: dustPair },
  { a: Kind.Star, b: Kind.Dust, handler: starDust },
  { a: Kind.Star, b: Kind.Comet, handler: absorbUnlessFresh },
  { a: Kind.Star, b: Kind.Planet, handler: captureRogues(absorbFirst) },
  { a: Kind.WhiteDwarf, b: Kind.Planet, handler: captureRogues(absorbFirst) },
  { a: Kind.NeutronStar, b: Kind.Planet, handler: captureRogues(absorbFirst) },
  { a: Kind.Planet, b: Kind.Dust, handler: passRogues(absorbUnlessFresh) },
  { a: Kind.Planet, b: Kind.Comet, handler: passRogues(absorbUnlessFresh) },
  { a: Kind.BlackHole, b: Kind.Dust, handler: blackHoleCapture(absorbUnlessFresh) },
  { a: Kind.BlackHole, b: Kind.Planet, handler: blackHoleCapture(guardRogues(absorbFirst)) },
  { a: Kind.BlackHole, b: Kind.Star, handler: blackHoleCapture(absorbFirst) },
  { a: Kind.BlackHole, b: Kind.Comet, handler: blackHoleCapture(absorbUnlessFresh) },
  { a: Kind.BlackHole, b: Kind.BlackHole, handler: mergeHeavier },
  { a: Kind.Star, b: Kind.Star, handler: starStar },
  { a: Kind.Planet, b: Kind.Planet, handler: passRogues(mergeHeavier) },
  { a: Kind.BlackHole, b: Kind.WhiteDwarf, handler: blackHoleCapture(absorbFirst) },
  { a: Kind.BlackHole, b: Kind.NeutronStar, handler: blackHoleCapture(absorbFirst) },
  { a: Kind.WhiteDwarf, b: Kind.WhiteDwarf, handler: mergeHeavier },
  { a: Kind.WhiteDwarf, b: Kind.NeutronStar, handler: mergeHeavier },
  { a: Kind.NeutronStar, b: Kind.NeutronStar, handler: mergeHeavier },
  { a: Kind.WhiteDwarf, b: Kind.Dust, handler: absorbUnlessFresh },
  { a: Kind.NeutronStar, b: Kind.Dust, handler: absorbUnlessFresh },
]

export const accretionFeature: Feature = defineFeature({
  id: 'accretion',
  dependsOn: ['collisions', 'dustCap'],
  systems: [igniteSystem, blackHoleJetSystem],
  interactions,
})
