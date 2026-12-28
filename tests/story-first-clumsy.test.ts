import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { courseTo, type Turns } from '../src/story/flight/first/turns'
import type { Ship } from '../src/story/flight/ship'
import { turnTo } from '../src/story/base/math'
import type { SkyView } from '../src/story/sky/view'
import type { Arrival } from '../src/story/start/arrival'
import { Castaway } from '../src/story/start/castaway'
import type { Found } from '../src/story/start/cradle'
import { FINDS } from '../src/story/start/start.constants'
import { dice, ofSeed, out, readyMade } from './helpers/firstFlight'
import { free, stayOf } from './helpers/postRig'
import { standInPage, storyRig, type Rig } from './helpers/storyRig'

const DT = 1 / 60
let leave: () => void = () => undefined
beforeAll(() => {
  leave = standInPage()
})
afterAll(() => leave())

const fly = (r: Rig, seconds: number, ...keys: string[]): void => {
  r.keys.clear()
  keys.forEach((k) => r.keys.add(k))
  for (let t = 0; t < seconds; t += DT) {
    r.loop.now?.step(DT, 0)
  }
  r.keys.clear()
}

/* The engine burns and she is his. */
const lit = (r: Rig): void => {
  for (let k = 0; k < 20 && !free(r); k++) {
    fly(r, 0.5, 'KeyW')
  }
}

/* One who turns her to either side for half a second to two, then holds W for one to three, and so on. Seconds until E is hers, or Infinity. */
function clumsy(r: Rig, seed: number, ends: number): number {
  const roll = dice(seed)
  for (let k = 0; k < 7; k++) {
    roll()
  }
  let t = 0
  while (t < ends) {
    for (const [keys, lasts] of [[roll() < 0.5 ? 'KeyA' : 'KeyD', 0.5 + roll() * 1.5], ['KeyW', 1 + roll() * 2]] as const) {
      for (let k = 0; k < lasts && t < ends; k += DT, t += DT) {
        fly(r, DT / 2, keys)
        if (stayOf(r).landings.place === 'over') {
          return t
        }
      }
    }
  }
  return Infinity
}

describe('who has never flown her', () => {
  test('turns her at random and holds W at random, and nearly always comes to the ringed world within a minute', async () => {
    const from = [...Array.from({ length: 24 }, (_, k) => ofSeed(k)), ...(await readyMade())]
    const took = Array.from({ length: 60 }, (_, k) => {
      const r = out(from[k % from.length])
      lit(r)
      return clumsy(r, k + 1, 120)
    }).sort((a, b) => a - b)
    const share = took.filter((t) => t <= 60).length / took.length
    console.log('clumsy: share within 60 s', share.toFixed(3), 'middle', took[30].toFixed(1), 'all', took.map((t) => t.toFixed(0)).join(' '))
    expect(share).toBeGreaterThanOrEqual(0.95)
  }, 300000)

  /* Out of the bang, her engine lit and her nose turned `off` its course. */
  const turned = (off: number): { r: Rig; ship: Ship; turns: Turns; left: () => number } => {
    const r = out(ofSeed(0))
    lit(r)
    const { flight: { ship, pilot }, beacon } = stayOf(r).scene
    ship.heading += off
    return { r, ship, turns: pilot.turns, left: () => turnTo(ship.heading, courseTo(beacon!.first!, ship)!) }
  }

  test('a key held turns her onto the course and no farther, the wrong way round too; without a key nothing turns her', () => {
    for (const [off, key] of [[-1.2, 'KeyD'], [1.2, 'KeyA'], [-1.2, 'KeyA'], [2.8, 'KeyD']] as const) {
      const { r, ship, turns, left } = turned(off)
      const was = ship.heading
      fly(r, 1)
      expect([ship.heading, turns.stands]).toEqual([was, false])
      fly(r, 4, key)
      expect([turns.stands, Math.abs(left()) < 0.06, Math.sign(ship.heading - was)]).toEqual([true, true, key === 'KeyD' ? 1 : -1])
      const nose = ship.heading
      fly(r, 1)
      expect([turns.stands, Math.abs(ship.heading - nose) < 0.001]).toEqual([true, true])
    }
  }, 60000)

  test('let go and pressed again the key turns her on, off the course gently, and W brings her there from where she stopped', () => {
    const { r, ship, turns } = turned(-1.2)
    fly(r, 3, 'KeyD')
    fly(r, 0.2)
    const nose = ship.heading
    fly(r, 1, 'KeyD')
    expect([turns.stands, ship.heading - nose > 0.2, ship.heading - nose < 1]).toEqual([false, true, true])
    fly(r, 2, 'KeyA')
    expect(turns.stands).toBe(true)
    fly(r, 12, 'KeyW')
    expect(stayOf(r).landings.place).toBe('over')
  }, 60000)

  test('once he has stood on a ground nothing stops her', () => {
    const r = out(ofSeed(0))
    lit(r)
    const { flight: { ship, pilot } } = stayOf(r).scene
    pilot.guide = { learns: false, first: null }
    const was = ship.heading
    fly(r, 3, 'KeyD')
    expect([pilot.turns.stands, ship.heading - was > 7]).toEqual([false, true])
  }, 60000)

  test('what he turned while the years ran does not count: she turns her nose onto the world once, as it comes in sight', () => {
    const r = storyRig(false, {}, ofSeed(0))
    const arrive = r.journey as unknown as { arrive(found: Found, view: SkyView, ship: Castaway): void }
    arrive.arrive(r.found, { u: 0.5, v: 0.5, box: 400 }, new Castaway(false))
    r.keys.add('KeyD')
    const seen: { share: number; heading: number }[] = []
    while (r.loop.now?.place === 'drift') {
      const at = r.loop.now as unknown as Arrival
      r.tick(DT)
      seen.push({ share: at.share, heading: stayOf(r).scene.pose.heading })
    }
    const at = (share: number): number => seen.findIndex((k) => k.share >= share)
    const between = (a: number, b: number): number[] => seen.slice(a + 1, b).map((k, n) => k.heading - seen[a + n].heading)
    /* His till then; then hers, one way and no more than half round. */
    expect(between(2, at(FINDS.from)).every((d) => d > 0)).toBe(true)
    const hers = between(at(FINDS.from), at(FINDS.to))
    const all = hers.reduce((sum, d) => sum + d, 0)
    expect([Math.abs(all) > 0.05, Math.abs(all) < 3.3, hers.filter((d) => d * all < -0.001).length]).toEqual([true, true, 0])
    const { flight: { ship }, beacon } = stayOf(r).scene
    const w = beacon!.first!
    expect(Math.abs(turnTo(ship.heading, Math.atan2(w.y - ship.y, w.x - ship.x)))).toBeLessThan(0.25)
  }, 60000)
})
