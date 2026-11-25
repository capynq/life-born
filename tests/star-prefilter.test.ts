import { expect, test } from 'bun:test'
import { ACCRETION } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { Kind, radiusFor } from '../src/sim/bodies'

function starCollisionsAt(oldHitFactor: number, ages: number, gapScale: number): number {
  const saved = ACCRETION.oldHitFactor
  Object.assign(ACCRETION, { oldHitFactor })
  try {
    const region = new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
    const { bodies } = region
    const gap = gapScale * 2 * radiusFor(Kind.Star, 12)
    const a = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const b = region.addBody({ kind: Kind.Star, x: gap, y: 0, mass: 12 })
    bodies.age[bodies.indexOf(a)] = ages
    bodies.age[bodies.indexOf(b)] = ages
    region.events.drain()
    collisionsFeature.systems?.[0].update(region, 1 / 30)
    return region.events.drain().filter((event) => event.type === 'starCollision').length
  } finally {
    Object.assign(ACCRETION, { oldHitFactor: saved })
  }
}

test('a tuned oldHitFactor above 1 (scripts/tune OLD_HIT) widens star contact past starHitScale, and the broadphase prefilter keeps those pairs', () => {
  expect(starCollisionsAt(2, 200, 0.045)).toBe(1)
})

test('at the default oldHitFactor settled stars just past starHitScale of their radius sum do not touch', () => {
  expect(starCollisionsAt(ACCRETION.oldHitFactor, 200, 0.045)).toBe(0)
  expect(starCollisionsAt(ACCRETION.oldHitFactor, 0, 0.02)).toBe(1)
})
