import { describe, expect, test } from 'bun:test'
import { FORE, WET } from '../src/story/land/ground/ground.constants'
import { DEN, FED } from '../src/story/hunters/hunters.constants'
import { rests } from '../src/story/hunters/ways/home'
import { huntOf } from '../src/story/hunters/ways/plan'
import { sneaks } from '../src/story/hunters/ways/sneak'
import { Stalk } from '../src/story/hunters/ways/stalk'
import { apart, offBy } from '../src/story/village/lay/lie'
import { DT, madeGround } from './helpers/storyAfoot'
import { ALONE, hunted, TOGETHER } from './helpers/storyHunters'

type Rig = ReturnType<typeof hunted>
const pack = (r: Rig) => r.hunters.pack!
const ledFor = (s: number) => {
  let left = s
  return { is: 'comes' as const, step: (dt: number) => (left -= dt) > 0 }
}

describe('one that knows him', () => {
  test('lies down at home while the others are out, and does not call them in', () => {
    const r = hunted(TOGETHER)
    const all = pack(r)
    all.knows(FED.needs)
    Object.assign(all, { mood: 'hunt', night: 1 })
    Object.assign(r.hunters.evening, { hour: 'night', s: 2, nights: 1, lasts: 1e4 })
    r.state.out = false
    r.step()
    const { friend, beasts } = all
    Object.assign(friend!, all.slot(0))
    rests(DT, friend!, 0, all, r.hunters.field, r.hunters.evening)
    expect([friend!.does, all.mood]).toEqual(['lie', 'hunt'])
    Object.assign(beasts[1], all.slot(1))
    rests(DT, beasts[1], 1, all, r.hunters.field, r.hunters.evening)
    expect<string>(all.mood).toBe('den')
  })
})

describe('knee-deep water', () => {
  const pool = { col: 264, row: 264 }
  const off = (col: number, row: number): number => Math.hypot(col - pool.col, (row - pool.row) / FORE)
  const goes = (wet: (col: number, row: number) => number, s: number) => {
    const r = hunted(ALONE, { ground: { ...madeGround((col, row) => ({ wet: wet(col, row) })), bears: true, airless: false } })
    r.stalked()
    const [who] = pack(r).beasts
    const to = offBy(pool, 70, 0)
    Object.assign(who, offBy(pool, -70, 0))
    let [still, longest] = [0, 0]
    for (let k = 0; k < s / DT && apart(who, to) > 4; k++) {
      const was = { col: who.col, row: who.row }
      sneaks(DT, who, { ...r.hunters.field, bars: [] }, to, 26, 0)
      const ran = who.does === 'walk' && who.speed > 3 && apart(was, who) < 0.01
      still = ran ? still + DT : 0
      longest = Math.max(longest, still)
      expect(r.here.wet(who.col, who.row)).toBeLessThanOrEqual(WET.shallow)
    }
    return { far: apart(who, to), longest }
  }

  test('it finds its way round a pool of it, and does not run on the spot at the edge', () => {
    const { far, longest } = goes((col, row) => (off(col, row) < 34 ? WET.knee : 0), 40)
    expect(far).toBeLessThan(5)
    expect(longest).toBeLessThan(0.5)
  })

  test('through shallows it goes straight on', () => {
    expect(goes((col, row) => (off(col, row) < 34 ? WET.shallow : 0), 9).far).toBeLessThan(5)
  })
})

describe('the one that creeps up on him', () => {
  test('is let go of as soon as something else has it, or it is his friend', () => {
    for (const how of ['led', 'friend'] as const) {
      const r = hunted(TOGETHER)
      const stalk = r.stalked()
      expect(r.run(90, () => stalk.creeps !== null)).toBe(true)
      const who = stalk.creeps!
      if (how === 'led') {
        who.led = ledFor(9)
      } else {
        Object.defineProperty(pack(r), 'friend', { get: () => who })
      }
      r.step()
      expect(stalk.creeps).not.toBe(who)
      expect(r.hunters.near).not.toBe(who)
    }
  })
})

describe('while he is aboard', () => {
  const dusk = (r: Rig): void => {
    r.herd.beasts.forEach((k) => Object.assign(k, { dead: true }))
    r.beasts.herds.length = 0
    Object.assign(r.hunters.evening, { hour: 'night', s: 2, nights: 1, lasts: 1e4 })
  }

  test('none is after him, and once he steps out they make up their mind', () => {
    const r = hunted()
    r.state.out = false
    dusk(r)
    r.run(5)
    expect([r.hunters.hunt, pack(r).mood, pack(r).night]).toEqual([null, 'den', 0])
    r.state.out = true
    r.run(0.1)
    expect(r.hunters.hunt).toBeInstanceOf(Stalk)
  })

  test('they go after a herd, if there is one, and never after him', () => {
    const r = hunted()
    r.step()
    const { field } = r.hunters
    const lots = (him: typeof field.him): Set<string> => new Set(Array.from({ length: 40 }, (_, world) => huntOf({ ...field, him }, Object.assign(pack(r), { rests: 0 }), { world, nights: 1 }, { takes: () => undefined, kills: () => undefined })?.of ?? 'none'))
    expect(lots(field.him)).toContain('him')
    expect([...lots(null)]).toEqual(['herd'])
  })
})

test('one of the ground before that something had is free again there', () => {
  const r = hunted(TOGETHER)
  r.step()
  const [who] = pack(r).beasts
  Object.assign(who, offBy(r.pilot, 30, 0), { led: ledFor(0.5), down: true })
  r.hunters.dens.parting = { pack: pack(r), by: { col: 0, row: 0 }, s: 0 }
  r.hunters.dens.pack = null
  r.hunters.dens.parts(DT, r.hunters.field, r.hunters.evening)
  expect(who.led).not.toBeNull()
  for (let k = 0; k < 1 / DT; k++) {
    r.hunters.dens.parts(DT, r.hunters.field, r.hunters.evening)
  }
  expect([who.led, who.down]).toEqual([null, false])
})

test('what one ground knew does not go with him to the next: whom they thanked, and a leap that missed', () => {
  const r = hunted()
  Object.assign(r.hunters, { thanked: 1, dodged: true })
  r.hunters.arrive(ALONE, 6, r.ship, { time: 0, first: false })
  const { thanked, dodged } = r.hunters as unknown as { thanked: number; dodged: boolean }
  expect([thanked, dodged]).toEqual([0, false])
})

test('what they have on their mind stays with them while he is away for a short time', () => {
  const r = hunted()
  Object.assign(pack(r), { night: 1, rests: 2, ate: 1 })
  r.hunters.arrive(ALONE, 5, r.ship, { time: 1, first: false })
  expect(pack(r)).toMatchObject({ night: 1, rests: 2, ate: 1 })
  expect(apart(pack(r).beasts[0], pack(r).den)).toBeLessThan(DEN.back)
})

test('a leap past him is known until it has been counted', () => {
  const r = hunted()
  const stalk = r.stalked()
  let n = 0
  stalk.step = () => {
    stalk.missed = n++ === 0
    return true
  }
  r.run(0.1)
  expect(r.hunters.dodged).toBe(true)
})

test('a crack of the rod is known until it has been counted', () => {
  const r = hunted()
  r.alone()
  const { rod } = r.works.hands
  r.run(1.5, undefined, true)
  r.run(0.5)
  expect(rod.blew).toBe(true)
  rod.clear()
  expect(rod.blew).toBe(false)
})
