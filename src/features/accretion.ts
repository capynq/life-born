import { ACCRETION } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { InteractionHandler } from '../engine/interactions'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind, radiusFor, type Bodies } from '../sim/bodies'
import { dampRelativeVelocity, mergeInto } from '../sim/merge'
import { hash32 } from '../sim/rng'

declare module '../engine/events' {
  interface EventMap {
    starBorn: { id: number; x: number; y: number; mass: number }
  }
}

function absorb(region: Region, keep: number, victim: number): number {
  const { bodies } = region
  const keepId = bodies.id[keep]
  mergeInto(bodies, keep, victim)
  region.removeBody(victim)
  return bodies.indexOf(keepId)
}

function heavierFirst(bodies: Bodies, i: number, j: number): [number, number] {
  const mi = bodies.mass[i]
  const mj = bodies.mass[j]
  if (mi !== mj) {
    return mi > mj ? [i, j] : [j, i]
  }
  return bodies.id[i] < bodies.id[j] ? [i, j] : [j, i]
}

function mergeHeavier(region: Region, i: number, j: number): void {
  const [keep, victim] = heavierFirst(region.bodies, i, j)
  absorb(region, keep, victim)
}

const absorbFirst: InteractionHandler = (region, keep, victim) => {
  absorb(region, keep, victim)
}

function shouldIgnite(bodies: Bodies, index: number): boolean {
  return bodies.kind[index] === Kind.Dust && bodies.mass[index] >= ACCRETION.starMass
}

function ignite(region: Region, index: number): void {
  const { bodies } = region
  const id = bodies.id[index]
  bodies.kind[index] = Kind.Star
  bodies.radius[index] = radiusFor(Kind.Star, bodies.mass[index])
  bodies.seed[index] = hash32(region.seed, id)
  region.events.emit('starBorn', { id, x: bodies.x[index], y: bodies.y[index], mass: bodies.mass[index] })
}

const dustPair: InteractionHandler = (region, i, j) => {
  const { bodies } = region
  const vRel = Math.hypot(bodies.vx[j] - bodies.vx[i], bodies.vy[j] - bodies.vy[i])
  const mass = bodies.mass[i] + bodies.mass[j]
  const vEscape = Math.sqrt((2 * region.config.G * mass) / (bodies.radius[i] + bodies.radius[j]))
  if (vRel >= ACCRETION.stick * vEscape) {
    dampRelativeVelocity(bodies, i, j, ACCRETION.damp)
    return
  }
  const [keep, victim] = heavierFirst(bodies, i, j)
  const survivor = absorb(region, keep, victim)
  if (shouldIgnite(region.bodies, survivor)) {
    ignite(region, survivor)
  }
}

const igniteSystem: System = {
  id: 'accretion.ignite',
  phase: 'post',
  order: 20,
  update(region: Region): void {
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      if (shouldIgnite(bodies, i)) {
        ignite(region, i)
      }
    }
  },
}

const interactions: { a: number; b: number; handler: InteractionHandler }[] = [
  { a: Kind.Dust, b: Kind.Dust, handler: dustPair },
  { a: Kind.Star, b: Kind.Dust, handler: absorbFirst },
  { a: Kind.Star, b: Kind.Comet, handler: absorbFirst },
  { a: Kind.Star, b: Kind.Planet, handler: absorbFirst },
  { a: Kind.Planet, b: Kind.Dust, handler: absorbFirst },
  { a: Kind.Planet, b: Kind.Comet, handler: absorbFirst },
  { a: Kind.BlackHole, b: Kind.Dust, handler: absorbFirst },
  { a: Kind.BlackHole, b: Kind.Planet, handler: absorbFirst },
  { a: Kind.BlackHole, b: Kind.Star, handler: absorbFirst },
  { a: Kind.BlackHole, b: Kind.Comet, handler: absorbFirst },
  { a: Kind.BlackHole, b: Kind.BlackHole, handler: mergeHeavier },
  { a: Kind.Star, b: Kind.Star, handler: mergeHeavier },
  { a: Kind.Planet, b: Kind.Planet, handler: mergeHeavier },
]

export const accretionFeature: Feature = defineFeature({
  id: 'accretion',
  dependsOn: ['collisions'],
  systems: [igniteSystem],
  interactions,
})
