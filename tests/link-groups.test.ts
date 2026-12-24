import { describe, expect, test } from 'bun:test'
import { linkGroups } from '../src/galaxies/linkGroups'
import { friendsOfFriends } from '../src/sim/fof'

function sameAsSim(x: number[], y: number[], ids: number[], link: number): void {
  expect(linkGroups(x, y, ids, link)).toEqual(friendsOfFriends(x, y, ids, link).groups)
}

describe('the page finds the groups the sim finds', () => {
  test('on clustered fields of many sizes and places', () => {
    let seed = 7
    const rnd = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let t = 0; t < 300; t++) {
      const n = 1 + Math.floor(rnd() * 500)
      const spread = 10 ** (rnd() * 6 - 1)
      const centres = Array.from({ length: 1 + Math.floor(rnd() * 6) }, () => [(rnd() - 0.5) * spread, (rnd() - 0.5) * spread])
      const x: number[] = []
      const y: number[] = []
      const ids: number[] = []
      for (let i = 0; i < n; i++) {
        const c = centres[Math.floor(rnd() * centres.length)]
        const reach = spread * (t % 2 === 0 ? 0.2 : 0.02)
        x.push(c[0] + (rnd() - 0.5) * reach)
        y.push(c[1] + (rnd() - 0.5) * reach)
        ids.push(Math.floor(rnd() * n))
      }
      sameAsSim(x, y, ids, 0.2 * Math.sqrt((spread * spread) / n))
    }
  })

  test('on a lattice, where friends stand exactly one linking length apart or just inside it', () => {
    const x = Array.from({ length: 400 }, (_, i) => (i % 20) - 10)
    const y = Array.from({ length: 400 }, (_, i) => Math.floor(i / 20) - 10)
    const ids = x.map((_, i) => i)
    for (const link of [0, 0.5, 1, 1.0000001, 1.4, 1.415, 2, 2.0000001, 100]) {
      sameAsSim(x, y, ids, link)
    }
  })

  test('two points in opposite corners of one cell stay apart when they are further than the linking length', () => {
    expect(linkGroups([0.01, 0.74], [0.01, 0.74], [0, 1], 1)).toEqual([[0], [1]])
    sameAsSim([0.01, 0.74], [0.01, 0.74], [0, 1], 1)
  })

  test('with points on top of each other, and a point with no place', () => {
    sameAsSim([1, 1, 1, 5, Number.NaN, 5], [2, 2, 2, 5, 0, 5], [3, 1, 2, 0, 4, 5], 0.5)
  })
})
