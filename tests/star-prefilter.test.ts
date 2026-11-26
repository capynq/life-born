import { expect, test } from 'bun:test'
import { ACCRETION } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { DeferredPairs } from '../src/features/collisionQueue'
import { Kind, radiusFor } from '../src/sim/bodies'
import { SpatialHash } from '../src/sim/spatialHash'
import { bodyStateHash } from '../src/sim/stateHash'
import { FIXTURE_600, openSave } from './helpers/civSim'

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

function absorbThenReach(): { first: number; second: number; absorbed: boolean; gap: number; reach: number } {
  const region = new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
  const { bodies } = region
  const rA = radiusFor(Kind.Star, 12)
  const rD = radiusFor(Kind.Dust, 2.5)
  const dAD = 0.8 * (rA + rD)
  const shift = (2.5 / 14.5) * dAD
  const a = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
  const d = region.addBody({ kind: Kind.Dust, x: dAD, y: 0, mass: 2.5 })
  const s = region.addBody({ kind: Kind.Star, x: shift, y: 0, mass: 12 })
  bodies.age[bodies.indexOf(a)] = 0
  bodies.age[bodies.indexOf(s)] = 0
  bodies.age[bodies.indexOf(d)] = 10
  region.events.drain()
  const resolve = collisionsFeature.systems?.[0]
  resolve?.update(region, 1 / 30)
  const first = region.events.drain().filter((event) => event.type === 'starCollision').length
  const absorbed = bodies.indexOf(d) < 0
  resolve?.update(region, 1 / 30)
  const second = region.events.drain().filter((event) => event.type === 'starCollision').length
  return { first, second, absorbed, gap: shift, reach: ACCRETION.starHitScale * 2 * rA }
}

test('a star that absorbs dust earlier in the pass and so lands on a dropped star pair merges with it in that same pass', () => {
  const r = absorbThenReach()
  expect(r.gap).toBeGreaterThan(r.reach)
  expect(r.gap).toBeLessThan(2 * radiusFor(Kind.Star, 12))
  expect(r.absorbed).toBe(true)
  expect(r.first).toBe(1)
  expect(r.second).toBe(0)
})

function fixtureRun(steps: number, prefilter: boolean): { hashes: string[]; putBack: number } {
  const original = SpatialHash.prototype.findOverlaps
  const pop = DeferredPairs.prototype.pop
  let putBack = 0
  DeferredPairs.prototype.pop = function (this: DeferredPairs): void {
    putBack++
    pop.call(this)
  }
  if (!prefilter) {
    SpatialHash.prototype.findOverlaps = function (this: SpatialHash, b, include, out, period) {
      return original.call(this, b, include, out, period, null)
    }
  }
  try {
    const host = openSave(FIXTURE_600)
    const hashes: string[] = []
    for (let k = 0; k < steps; k++) {
      host.region.step()
      if (k % 100 === 99) {
        hashes.push(bodyStateHash(host.region.bodies))
      }
    }
    return { hashes, putBack }
  } finally {
    SpatialHash.prototype.findOverlaps = original
    DeferredPairs.prototype.pop = pop
  }
}

test('the prefilter is exact: the 600 game-s fixture runs bit-identical with the star pairs dropped and with every pair listed, and dropped pairs are put back along the way', () => {
  const on = fixtureRun(3000, true)
  const off = fixtureRun(3000, false)
  expect(off.putBack).toBe(0)
  expect(on.putBack).toBeGreaterThan(0)
  expect(on.hashes).toEqual(off.hashes)
}, 600_000)
