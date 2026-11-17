import { STELLAR } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Flag, Kind, radiusFor } from '../sim/bodies'
import { hash32 } from '../sim/rng'
import { emitEjecta } from './dustCap'
import { noteDeath, noteStarExit, noteStellarHole, type DeathEnd } from './starLedger'
import { fuelOf, FUEL_COMPONENT, setFuel } from './stellarFuel'
import { captureHost, noteStarDeath } from './planetSystems'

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

  const host = captureHost(region, index)
  noteStarExit(region, id, 'oldAge', bodies.age[index], mass)
  region.removeBody(index)
  const remnantId = region.addBody({ kind: outcome.kind, x, y, vx, vy, mass: outcome.remnantMass })
  const ejecta = emitEjecta(
    region,
    x,
    y,
    vx,
    vy,
    mass - outcome.remnantMass,
    outcome.speed,
    radiusFor(outcome.kind, outcome.remnantMass) + EJECTA_CLEARANCE,
  )

  const remnant = bodies.indexOf(remnantId)
  bodies.mass[remnant] += ejecta.remnantMass
  bodies.radius[remnant] = radiusFor(outcome.kind, bodies.mass[remnant])
  bodies.seed[remnant] = hash32(region.seed, remnantId)
  region.markAccelDirty()
  noteStarDeath(region, host, remnantId, outcome.kind)

  const remnantMass = bodies.mass[remnant]
  if (outcome.kind === Kind.BlackHole) {
    noteStellarHole(region, remnantMass)
  }
  noteDeath(region, x, y, outcome.end, ejecta.emittedMass, ejecta.remnantMass, remnantMass)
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

const ageSystem: System = {
  id: 'stellarEvolution.age',
  phase: 'post',
  order: 25,
  rateHz: STELLAR.rateHz,
  update(region: Region, dt: number): void {
    const { bodies } = region
    const dying: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.Star) {
        continue
      }
      const id = bodies.id[i]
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
  },
}

export const stellarEvolutionFeature: Feature = defineFeature({
  id: 'stellarEvolution',
  dependsOn: ['dustCap'],
  components: [FUEL_COMPONENT],
  systems: [ageSystem],
})
