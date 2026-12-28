import { describe, expect, test } from 'bun:test'
import type { Bench } from '../src/story/hands/bench'
import type { Loose } from '../src/story/hands/things/loose'
import { CLOTHS, PATCHES } from '../src/story/suit/suit.constants'
import { patchesOf, Suit } from '../src/story/suit/suit'
import { earnsBy, firstOf, offered, placeOf } from '../src/story/suit/offer/first'
import { PLACES } from '../src/story/suit/offer/offer.constants'
import { firstWorlds, reachOf, type Reach } from '../src/story/suit/offer/reach'
import { clothOf, sewnFor, takesCloth, type Home } from '../src/story/suit/offer/given'
import { wreckWorldOf } from '../src/story/play/wreckWorld'
import { kinOf } from '../src/story/hunters/kin'
import { planetSeed } from '../src/surface/seed'
import { readyMade, type From } from './helpers/firstFlight'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const KEY = { sysId: 1, slot: 2, moon: -1, spot: 5 }
const ALL_OF = { places: PLACES, people: true }
const drawn = (seed: number, reach: Reach = ALL_OF) => ({ seed, reach })
const seedFor = (is: (seed: number) => boolean): number => Array.from({ length: 200 }, (_, k) => k + 1).find(is) ?? 0

function bench(seed: number, { hurt = false, acts = [] as string[] } = {}) {
  const suit = new Suit()
  suit.seed = seed
  const b = { gear: { suit }, pilot: { col: 9, row: 9 }, here: { at: () => 0, wet: () => 0, height: (col: number) => (col > 15 && col < 25 ? 12 : 0), ground: { hamlets: [], trees: [], stones: [] } }, yard: { key: KEY, things: [] }, needs: { hurt: () => hurt }, finds: { lore: { times: (k: string) => acts.filter((a) => a === k).length } } } as unknown as Bench
  return { b, suit }
}
const tossed: unknown[] = []
const loose = { toss: (...all: unknown[]) => tossed.push(all), cheer: () => undefined } as unknown as Loose
const home = (id: number, gifts: number): Home => ({ key: `7:${id}`, id, seed: 70 + id, dye: [200, 80, 60], gifts })

describe('what a universe offers him', () => {
  test('is drawn from its seed: which piece first, where the mask lies, what earns the cloak', () => {
    const seeds = Array.from({ length: 200 }, (_, k) => k + 1)
    expect(new Set(seeds.map((k) => firstOf(drawn(k)))).size).toBe(2)
    expect(new Set(seeds.map((k) => placeOf(drawn(k)))).size).toBe(3)
    expect(new Set(seeds.map(earnsBy)).size).toBe(2)
    expect(seeds.map((k) => firstOf(drawn(k)))).toEqual(seeds.map((k) => firstOf(drawn(k))))
  })

  test('comes after his first mending, the second piece after the first or another star', () => {
    const seed = seedFor((k) => firstOf(drawn(k)) === 'mask')
    const of = (how: Parameters<typeof bench>[1], garb: 'mask' | 'cloak'): boolean => {
      const { b, suit } = bench(seed, how)
      return offered(b, suit, garb)
    }
    expect(of({ hurt: true }, 'mask')).toBe(false)
    expect(of({}, 'mask')).toBe(true)
    expect(of({ hurt: true, acts: ['rise'] }, 'mask')).toBe(true)
    expect(of({}, 'cloak')).toBe(false)
    expect(of({ acts: ['leap'] }, 'cloak')).toBe(true)
    const { b, suit } = bench(seed)
    suit.wear('mask')
    expect([offered(b, suit, 'mask'), offered(b, suit, 'cloak')]).toEqual([false, true])
  })
})

describe('what he can come to without a leap', () => {
  const at = ({ frame, seed, found = firstStar(frame, seed) }: From) => {
    const system = flownSystem(found)
    const wreck = wreckWorldOf(system, found.cradle)
    return { system, cradle: found.cradle, wreck, first: firstWorlds(system, found.cradle), reach: reachOf(system, found.cradle, wreck), planets: system.facts.planets, starSeed: system.facts.starSeed }
  }
  const holds = (from: From): string => {
    const { cradle, wreck, first, reach, planets, starSeed } = at(from)
    const slots = first.map((w) => planets[w.planet].slot)
    const garb = firstOf(drawn(from.seed, reach))
    const place = placeOf(drawn(from.seed, reach))
    const green = slots.includes(cradle.wet)
    const there = garb === 'cloak' ? reach.people && green : place === 'wreck' ? first.some((w) => w.moon === wreck?.moon && planets[w.planet].slot === wreck.slot) : place === 'staff' ? first.length > 0 : green && kinOf(planetSeed(starSeed, cradle.wet)) !== null
    expect([from.seed, garb, place, there]).toEqual([from.seed, garb, place, true])
    return garb === 'cloak' ? garb : place
  }

  test('is there on the first three worlds with ground in 200 universes, in every way there is', () => {
    const { host, frame, seed } = openAge600()
    const met = new Map<string, number>()
    for (let k = 0; k < 200; k++) {
      const what = holds({ host, frame, seed: seed + k })
      met.set(what, (met.get(what) ?? 0) + 1)
    }
    expect([...met.keys()].sort()).toEqual(['cloak', 'den', 'staff', 'wreck'])
    expect(Math.min(...met.values())).toBeGreaterThan(8)
  }, 60000)

  test('and in those that come with the game', async () => {
    for (const from of await readyMade()) {
      expect(['cloak', 'den', 'staff', 'wreck']).toContain(holds(from))
    }
  }, 60000)

  test('one of the two is left where there is no life, or no old ship', () => {
    for (let seed = 1; seed < 60; seed++) {
      const dead = drawn(seed, { places: ['staff'], people: false })
      expect([firstOf(dead), placeOf(dead)]).toEqual(['mask', 'staff'])
      expect(['den', 'staff']).toContain(placeOf(drawn(seed, { places: ['den', 'staff'], people: true })))
      expect(firstOf(drawn(seed, { places: [], people: true }))).toBe('cloak')
    }
  })
})

describe('the cloak a village sews', () => {
  const gift = seedFor((k) => firstOf(drawn(k)) === 'cloak' && earnsBy(k) === 'gift')
  const deed = seedFor((k) => firstOf(drawn(k)) === 'cloak' && earnsBy(k) === 'saved')

  test('is earned by the deed of this universe', () => {
    expect(sewnFor(bench(gift).b, home(1, 0))).toBeNull()
    expect(sewnFor(bench(gift).b, home(1, 1))?.kind).toBe('cloak')
    const { b, suit } = bench(deed)
    expect(sewnFor(b, home(1, 1))).toBeNull()
    expect(sewnFor(b, home(1, 3))?.kind).toBe('cloak')
    suit.saved = 71
    expect(sewnFor(b, home(1, 0))?.kind).toBe('cloak')
    expect(sewnFor(b, home(2, 0))).toBeNull()
  })

  test('lies there as his, and each other village sews one patch of its own at the one he wears', () => {
    const { b, suit } = bench(gift)
    const first = sewnFor(b, home(0, 1))
    if (first === null) {
      throw new Error('nothing was sewn')
    }
    takesCloth(b, loose, first, { col: 20, row: 9 }, '7:0')
    expect(suit.owns('cloak')).toBe(true)
    const { col } = suit.on(KEY)[0]
    expect(col < 15 || col > 25).toBe(true)
    expect(suit.wears('cloak')).toBe(false)
    expect(suit.patches).toEqual(patchesOf(first.shape))
    expect(sewnFor(b, home(1, 1))).toBeNull()
    suit.wear('cloak')
    expect(sewnFor(b, home(0, 1))).toBeNull()
    expect(sewnFor(b, home(1, 0))).toBeNull()
    for (let id = 1; id < 9; id++) {
      const patch = sewnFor(b, home(id, 1))
      if (patch !== null) {
        expect(patchesOf(patch.shape)).toEqual([clothOf(home(id, 1))])
        takesCloth(b, loose, patch, { col: 20, row: 9 }, home(id, 1).key)
      }
    }
    expect(suit.patches.length).toBe(PATCHES)
    expect(new Set(suit.patches).size).toBeGreaterThan(3)
    const again = new Suit()
    again.restore(JSON.parse(JSON.stringify(suit.state)))
    expect(again.state).toEqual(suit.state)
    expect([again.sewnBy('7:0'), again.sewnBy('7:8')]).toEqual([true, false])
  })

  test('has a colour for every village', () => {
    const all = [0, 1, 2, 3].map((id) => clothOf(home(id, 0)))
    expect(new Set(all).size).toBe(4)
    expect(all.every((k) => k >= 0 && k < CLOTHS.length)).toBe(true)
  })
})
