import { expect, test } from 'bun:test'
import { LANE, lanesOf } from '../src/render/trafficLanes'
import type { SystemCraft } from '../src/render/trafficTypes'
import type { PlanetSpec } from '../src/systems'
import { nearestWorlds } from '../src/systems/nearWorlds'

/* The one order in which a people reaches the worlds of its system (LB-143). */

const world = (index: number, x: number): PlanetSpec => ({ index, x, moons: [], composition: 'rocky' }) as unknown as PlanetSpec
const SEAT = world(2, 1)
const PLANETS = [world(0, 0.25), world(1, 0.5), SEAT, world(3, 2), world(4, 3), world(5, 30)]

test('the nearest by how many times farther they are, a tie by index, the seat never', () => {
  expect(nearestWorlds(PLANETS, SEAT).map((p) => p.index)).toEqual([1, 3, 4, 0, 5])
  expect(nearestWorlds([SEAT], SEAT)).toEqual([])
})

test('the list it was given stays as it was', () => {
  const before = [...PLANETS]
  nearestWorlds(PLANETS, SEAT)
  expect(PLANETS).toEqual(before)
})

test('a people\'s lanes go to them in that order', () => {
  const craft = { seat: 2, hops: 2, busy: 1, habitats: 0, builders: 0, builderSeat: -1, swarm: 0 } as unknown as SystemCraft
  const reached = lanesOf(craft, PLANETS, 1, 1).filter((l) => l.kind === LANE.hop).map((l) => l.to!.index)
  expect(reached.length).toBeGreaterThan(1)
  expect(reached).toEqual(nearestWorlds(PLANETS, SEAT).slice(0, reached.length).map((p) => p.index))
})
