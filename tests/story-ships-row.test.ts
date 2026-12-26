import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { makersAt } from '../src/story/station/ofPeople'
import type { Make } from '../src/story/station/ships/make'
import { inRow, purposeOf } from '../src/story/station/ships/row'
import { wayOf } from '../src/story/station/ships/shipwright'
import { newYard, type YardKept } from '../src/story/station/yard/growth'
import { YARD } from '../src/story/station/yard/growth.constants'
import { Yard, type Makers } from '../src/story/station/yard/yard'
import { STAGE } from '../src/systems/civ/config'
import { EVERY_WAY, peopleOf } from './helpers/shipRig'
import { standInPage } from './helpers/storyRig'
import { MAKERS, TAKES } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const print = (make: Make): string => JSON.stringify([make.x0, make.x1, make.order, make.feet, make.moments, Array.from({ length: 90 }, (_, k) => make.ridge(make.x0 + k * 10))])
const at = (ships: number): number => YARD.after + TAKES * ships
const makersOf = (seed: number, civ: number, since: number): Makers => {
  const row = Object.assign(new Array<number>(CIV_ROW_COLUMNS).fill(0), { 0: civ, 1: -1, 3: 2, 6: STAGE.spacefaring, 7: since, 8: 5e8, 25: 40 })
  return makersAt({ civRows: Float64Array.from(row) }, seed, 40)!
}

describe('the row of ships in a people\'s yard', () => {
  test('has every purpose in it, no two alike in a row, and guns only where they are wanted', () => {
    for (let seed = 1; seed < 80; seed++) {
      const who = peopleOf(seed)
      const row = Array.from({ length: 12 }, (_, n) => purposeOf(who, n))
      row.forEach(({ purpose, before }, n) => {
        expect(purpose).not.toBe(row[n + 1]?.purpose)
        expect(before).toBe(row.slice(0, n).filter((k) => k.purpose === purpose).length)
      })
      expect(new Set(row.slice(0, 4).map(({ purpose }) => purpose)).size).toBe(who.warlike ? 4 : 3)
      expect(row.some(({ purpose }) => purpose === 'warship')).toBe(who.warlike)
    }
  })

  test('is never the same ship twice in a dozen', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(new Set(Array.from({ length: 12 }, (_, n) => print(inRow(peopleOf(seed), n)))).size).toBe(12)
    }
  })

  test('is their own: who they are follows from the universe and their number alone', () => {
    const ways = new Set<string>()
    for (let civ = 0; civ < 30; civ++) {
      const [now, later] = [makersOf(7, civ, 9e8), makersOf(7, civ, 9e8)]
      expect(now).toEqual(later)
      ways.add(wayOf({ ...now.by, era: 0 }))
    }
    expect(ways.size).toBe(EVERY_WAY.length)
    expect(makersOf(7, 3, 9e8).by.seed).not.toBe(makersOf(8, 3, 9e8).by.seed)
  })

  test('goes on in a sleep, and is the same for one who comes back or was never away', () => {
    const own = newYard(MAKERS.civ, 0)
    let now = at(0.5)
    const yard = new Yard(own, MAKERS, () => now, false)
    let last = yard.how
    for (const ships of [1.3, 2.6, 2.7, 7.05]) {
      now = at(ships)
      yard.step(1 / 60, null)
      const n = Math.floor(ships)
      expect(yard.hull.ship).toBe(n)
      expect(yard.how === last).toBe(ships === 2.7)
      expect(yard.look.make).toBe(yard.how)
      expect(print(yard.how)).toBe(print(inRow(MAKERS.by, n)))
      const back = new Yard(JSON.parse(JSON.stringify(own)) as YardKept, MAKERS, () => now, false)
      expect(print(back.how)).toBe(print(yard.how))
      expect(back.hull).toEqual(yard.hull)
      const { x } = yard.crane.hook
      expect(yard.plan.hard.at(-1)!.top(x)).toBe(yard.how.ridge(x))
      last = yard.how
    }
  })
})
