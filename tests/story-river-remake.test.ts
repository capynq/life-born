import { describe, expect, test } from 'bun:test'
import { rootedOf } from '../src/story/village/lay/stands'
import { apart } from '../src/story/village/lay/lie'
import { farming, greenPrep, peopleWith } from './helpers/storyGround'
import { compare, letOut, overlaps, remake, type World } from './helpers/storyRemake'
import { bake } from './helpers/storyRiver'

/* Grounds that once came back other than he left them. */
const LEFT: readonly (readonly [World, number])[] = [
  ['frozen', 962], ['frozen', 5650], ['frozen', 5233], ['frozen', 6893],
  ['temperate', 862], ['temperate', 1618], ['temperate', 2149],
]
/* Those whose beds once climbed; nobody lives on them. */
const CLIMBED = [1287, 8614]
/* Grounds with farming villages, so far from each other from the first on. */
const VILLAGES = { from: 1000, apart: 431, looks: 3 } as const
/* Every ground is made several times over. */
const SLOW = 30_000

describe('a ground made anew is the ground he left', () => {
  test.each(LEFT)('%s %i: the water, the beds, the stones, the houses and the way across', (world, cell) => {
    const was = letOut(world, cell)!
    const { water, ...differs } = compare(was.g, remake(was))
    expect(was.rests).toBe(true)
    expect(water).toBeGreaterThan(0)
    expect(differs).toEqual({ lost: 0, flooded: 0, beds: expect.any(Number), stonesCame: 0, stonesGone: 0, stonesWet: 0, houses: 0, drowned: 0, over: 0, shut: 0, opened: 0, feet: 0 })
    expect(differs.beds).toBeLessThanOrEqual(2)
  }, SLOW)

  test.each(CLIMBED)('frozen %i: no bed climbs on the way down', (cell) => {
    const was = letOut('frozen', cell, false)!
    expect(was.climbs).toBeLessThan(2)
    expect(compare(was.g, remake(was)).flooded).toBe(0)
  }, SLOW)
})

describe('houses he knew, as their village grows', () => {
  test('they stay where they were and never stand in each other', () => {
    let grown = 0
    for (let k = 0; k < VILLAGES.looks; k++) {
      const cell = VILLAGES.from + k * VILLAGES.apart
      const spot = bake(cell).spot
      const people = (era: number) => peopleWith([farming(spot, { era })])
      const first = bake(cell, { people: people(0), prep: greenPrep })
      const known = [...first.hamlets, ...first.ruins].map(rootedOf)
      const huts = first.hamlets.flatMap((h) => h.huts)
      for (const era of [1, 3]) {
        const next = bake(cell, { people: people(era), known })
        const after = next.hamlets.flatMap((h) => h.huts)
        expect(overlaps(next)).toBe(0)
        expect(after.filter((h) => huts.some((q) => apart(q, h) < 0.6)).length).toBe(huts.length)
        grown += after.length
      }
    }
    expect(grown).toBeGreaterThan(0)
  }, SLOW)
})
