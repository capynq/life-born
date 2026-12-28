import { describe, expect, test } from 'bun:test'
import { AsOne } from '../src/story/suit/mask/asOne'
import { HUNGER, KIN, TURNS } from '../src/story/suit/mask/mask.constants'
import { Stalk } from '../src/story/hunters/ways/stalk'
import { apart, offBy } from '../src/story/village/lay/lie'
import { ALONE, hunted, TOGETHER } from './helpers/storyHunters'

/* Night, he stands alone with the mask on, and they are out. */
function masked(world = TOGETHER) {
  const r = hunted(world)
  const { suit } = r.gear
  suit.wear('mask')
  r.pilot.suit = suit
  r.stalked()
  r.step()
  const hunt = (): AsOne => r.hunters.hunt as AsOne
  const comes = (is: AsOne['is'], s = 60): boolean => r.run(s, () => hunt().is === is)
  const near = (): number[] => r.hunters.beasts.map((k) => apart(k, r.pilot))
  return { ...r, suit, hunt, comes, near }
}

describe('the mask among those that hunt', () => {
  test('those that were after him come to him as to one of theirs', () => {
    const r = masked()
    expect(r.hunt()).toBeInstanceOf(AsOne)
    expect(r.comes('sniffs')).toBe(true)
    expect(r.comes('beside', KIN.sniffs + 1)).toBe(true)
    r.run(8)
    expect(Math.max(...r.near())).toBeLessThan(KIN.beside + KIN.more * 2 + KIN.starts)
    expect(r.hunt().turns).toBeNull()
    expect(r.works.bench.pilot.down).toBeLessThanOrEqual(0)
  })

  test('one alone does so too', () => {
    const r = masked(ALONE)
    expect(r.comes('beside')).toBe(true)
  })

  test('they go along with him where he goes', () => {
    const r = masked()
    r.comes('beside')
    const from = { col: r.pilot.col, row: r.pilot.row }
    for (let k = 0; k < 8 * 60; k++) {
      r.pilot.col += 30 / 60
      r.step()
    }
    expect(apart(r.pilot, from)).toBeGreaterThan(200)
    expect(Math.max(...r.near())).toBeLessThan(90)
    expect(r.hunt()).toBeInstanceOf(AsOne)
  })

  test('his bare face turns them, and they are after him after a breath', () => {
    const r = masked()
    r.comes('beside')
    r.suit.lay('mask', { sysId: 1, slot: 1, moon: -1, spot: 5 }, r.pilot)
    r.run(0.5)
    expect(r.hunt().turns?.why).toBe('bare')
    expect(r.hunters.windsOf(r.hunters.beasts[0])).toBeGreaterThan(0.1)
    r.run(TURNS.s)
    expect(r.hunters.hunt).toBeInstanceOf(Stalk)
    r.suit.wear('mask')
    r.run(1)
    expect(r.hunters.hunt).toBeInstanceOf(Stalk)
  })

  test('the mask on again within that breath makes it good', () => {
    const r = masked()
    r.comes('beside')
    r.suit.lay('mask', { sysId: 1, slot: 1, moon: -1, spot: 5 }, r.pilot)
    r.run(0.8)
    r.suit.wear('mask')
    r.run(TURNS.s)
    expect(r.hunt()).toBeInstanceOf(AsOne)
    expect(r.hunt().turns).toBeNull()
  })

  test('a blow is not made good', () => {
    const r = masked()
    r.comes('beside')
    r.hunt().strikes()
    r.run(TURNS.s + 0.2)
    expect(r.hunters.hunt).toBeInstanceOf(Stalk)
  })

  test('who begins to doubt shows it at once: a step back, the hair up and the ears laid back, and again as before once it is made good', () => {
    const r = masked()
    r.comes('beside')
    r.run(3)
    expect(r.hunters.beasts.every((k) => k.pose.hackles === 0)).toBe(true)
    r.suit.lay('mask', { sysId: 1, slot: 1, moon: -1, spot: 5 }, r.pilot)
    r.step()
    const from = r.near()
    r.run(TURNS.backs)
    expect(Math.min(...r.hunters.beasts.map((k) => k.pose.hackles))).toBeGreaterThan(0.9)
    expect(r.near().every((d, n) => d > from[n] + 2)).toBe(true)
    expect(r.hunt().turns).not.toBeNull()
    r.suit.wear('mask')
    r.run(1.5)
    expect(r.hunters.beasts.every((k) => k.pose.hackles === 0)).toBe(true)
  })

  test('only those near him take him for one of theirs, whatever the others are about', () => {
    const r = hunted(TOGETHER)
    const { suit } = r.gear
    suit.wear('mask')
    r.pilot.suit = suit
    const stalk = r.stalked()
    r.hunters.beasts.forEach((k, n) => Object.assign(k, offBy(r.pilot, KIN.sees + 60, n * 20)))
    r.step()
    expect(r.hunters.hunt).toBe(stalk)
    Object.assign(r.hunters.beasts[0], offBy(r.pilot, KIN.sees - 10, 0))
    r.step()
    expect(r.hunters.hunt).toBeInstanceOf(AsOne)
  })

  test('hungry they beg and then turn; fed they stay the night', () => {
    const [hungry, fed] = [masked(), masked()]
    for (const r of [hungry, fed]) {
      expect(r.comes('beside')).toBe(true)
    }
    fed.hunt().feeds()
    hungry.run(HUNGER.begs + 5)
    expect(hungry.hunt().turns).toBeNull()
    hungry.run(HUNGER.turns - HUNGER.begs - 5 + TURNS.s + 0.5)
    fed.run(HUNGER.turns + TURNS.s + 1)
    expect([hungry.hunters.hunt instanceof Stalk, fed.hunters.hunt instanceof AsOne]).toEqual([true, true])
  })
})
