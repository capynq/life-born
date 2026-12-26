import { describe, expect, test } from 'bun:test'
import { Finds, noFinds } from '../src/story/hands/finds'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import type { Dream } from '../src/story/land/aboard/dream'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { MAT_AT } from '../src/render/closer/light/lut'
import type { Ground } from '../src/story/land/ground/ground'
import { Here } from '../src/story/land/here'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { errand } from '../src/story/village/folk/errands'
import { Folk } from '../src/story/village/folk/folk'
import { NOTHING, withKin, type Given } from '../src/story/village/gifts'
import { inHomes, overHouse } from '../src/story/village/homes'
import { countOf, roleFor, roomFor, type Kin, type Role } from '../src/story/village/roles/role'
import { apart } from '../src/story/village/lay/lie'
import { clearOf } from '../src/story/village/lay/plot'
import type { Village } from '../src/story/village/village'
import { SHOD, STONE } from '../src/story/village/village.constants'
import { M } from '../src/render/closer/mats.constants'
import { guestsOf, keptOf, kinOf } from './helpers/storyFolk'
import { farming, greenPrep, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'

const SPOT = 30 * MAP.cols + 60
const KEY = '4242:3'
const ask = (given?: Given, over: Partial<Village> = {}, fallen = false) => {
  const town = farming(SPOT, over)
  return { prep: greenPrep, cell: SPOT, find: false, people: fallen ? peopleWith([], [town]) : peopleWith([town]), light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, given }
}
const MANY: Given = { [KEY]: kinOf({ smith: 2, carrier: 2, gardener: 3 }) }
const BARE = bakeGround(ask())
const RICH = bakeGround(ask(MANY))
const count = (g: Ground, mat: number): number => g.tones.reduce((n, t) => n + (t >>> MAT_AT === mat ? 1 : 0), 0)

describe('what he gave', () => {
  test('makes a smith, a carrier or a gardener, a few of each and more in a larger village', () => {
    const of = (kin: Kin) => (role: Role): number => countOf(kin, role)
    expect(['iron', 'water', 'green'].map((kind) => roleFor(kind as 'iron', of({}), 6))).toEqual(['smith', 'carrier', 'carrier'])
    expect(roleFor('green', of(kinOf({ carrier: 1 })), 6)).toBe('gardener')
    expect(roleFor('jar', of({}), 6)).toBeNull()
    for (const huts of [3, 12]) {
      const kin: Record<string, Role> = {}
      let n = 0
      for (let next = roleFor('iron', of(kin), huts); next !== null; next = roleFor('iron', of(kin), huts)) {
        kin[n++] = next
      }
      expect(n).toBe(roomFor(huts))
    }
    expect(roomFor(12)).toBeGreaterThan(roomFor(3))
  })

  test('stays with the one it was given to, and nothing is written while there is none', () => {
    const once = withKin(NOTHING, 'a', { 4: 'smith' })
    expect(withKin(once, 'a', { 7: 'carrier' })).toEqual({ a: { 4: 'smith', 7: 'carrier' } })
    expect(once).toEqual({ a: { 4: 'smith' } })
    expect(NOTHING).toEqual({})
    const finds = new Finds(noFinds(null))
    expect('given' in finds.state).toBe(false)
    finds.gifts.given = withKin(finds.gifts.given, KEY, { 4: 'smith' })
    expect(new Finds(structuredClone(finds.state)).gifts.given).toEqual({ [KEY]: { 4: 'smith' } })
  })

  test('goes over into the place when he sleeps, of villages he has left too, and is counted once', () => {
    withWorker((worker) => {
      const { scene, says, go } = landing(worker)
      const spot = scene.lands.now?.spot ?? 0
      says.news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
      go(40, () => scene.phase === 'foot')
      const { folk } = scene.villages
      const here = new Here()
      here.ground = RICH
      folk.arrive(RICH, peopleWith([farming(SPOT)]))
      const { memory } = folk.places[0]
      memory.trust = 0.5
      memory.kept.push(keptOf('carrier', 2), keptOf('smith', 5, 4))
      folk.leave()
      const guests = guestsOf(scene.ship)
      const share = (now: number, years = now > 0): void => scene.villages.step(0.05, guests, { share: now } as Dream, years)
      share(0.5)
      expect(scene.ports.finds.gifts.given).toEqual({})
      share(1)
      share(1)
      expect(scene.ports.finds.gifts.given).toEqual({ [KEY]: { 2: 'carrier', 5: 'smith' } })
      expect(memory).toEqual({ trust: 0, calm: 0, kept: [], thanks: { brought: 0 }, jar: null })
      share(0)
      share(1)
      expect(scene.ports.finds.gifts.given).toEqual({ [KEY]: { 2: 'carrier', 5: 'smith' } })
      /* Years ran in a nap too short for a dream: they count as well. */
      share(0)
      memory.kept.push(keptOf('smith', 6, 4))
      share(0)
      expect(memory.kept).toHaveLength(1)
      share(0.3)
      share(0.2, false)
      expect(scene.ports.finds.gifts.given[KEY]).toEqual({ 2: 'carrier', 5: 'smith', 6: 'smith' })
    })
  })

  test('has the ground made anew once', () => {
    withWorker((worker) => {
      const { scene, says, go, desk } = landing(worker)
      go(40, () => scene.phase === 'foot')
      const spot = scene.here.ground?.spot ?? -1
      scene.afoot.send(null)
      go(20, () => scene.phase === 'aboard')
      says.news = quietNews({ people: peopleWith([farming(spot)]), peopled: true, lived: true })
      go(4)
      const was = desk.grounds.length
      const { finds } = scene.ports
      finds.gifts.given = withKin(finds.gifts.given, 'another:1', kinOf({ smith: 1, carrier: 1 }))
      go(3)
      expect(desk.grounds.length).toBe(was)
      finds.gifts.given = withKin(finds.gifts.given, KEY, kinOf({ carrier: 1 }))
      go(4)
      expect(desk.grounds.length).toBe(was + 1)
      expect(scene.here.ground?.hamlets[0].keepsakes?.well).not.toBeNull()
      /* What is given while a ground is being made is for the next one. */
      finds.gifts.given = withKin(finds.gifts.given, KEY, kinOf({ gardener: 1 }))
      go(4, () => scene.lands.busy)
      finds.gifts.given = withKin(finds.gifts.given, KEY, { 11: 'smith' })
      go(8)
      expect(scene.here.ground?.hamlets[0].keepsakes?.iron).toBe(1)
    })
  })
})

describe('a village that was given something long ago', () => {
  const [bare, rich] = [BARE.hamlets[0], RICH.hamlets[0]]
  const well = rich.keepsakes?.well
  const garden = rich.keepsakes?.garden

  test('has a well and a garden on free ground, and is else as it was', () => {
    if (well == null || garden == null) {
      throw new Error('no room for them')
    }
    expect(bare.keepsakes).toBeUndefined()
    expect({ ...rich, keepsakes: undefined }).toEqual({ ...bare, keepsakes: undefined })
    for (const h of rich.huts) {
      expect(apart(h, well)).toBeGreaterThan(h.r + well.r)
      expect(clearOf(garden, h, h.r)).toBe(true)
      expect(clearOf(garden, h.out, 0)).toBe(true)
    }
    expect(rich.plots.every((p) => clearOf(p, well, well.r))).toBe(true)
    expect(clearOf(garden, well, well.r)).toBe(true)
    expect(rich.stone === null || apart(rich.stone, well) > STONE.half + well.r).toBe(true)
    expect(RICH.trees.every((t) => apart(t, well) > well.r && clearOf(garden, t, 0))).toBe(true)
    expect(count(RICH, M.blossom)).toBeGreaterThan(count(BARE, M.blossom) + 10)
  })

  test('has only what came of the gifts it got, larger for more of them', () => {
    const of = (some: Partial<Record<Role, number>>) => bakeGround(ask({ [KEY]: kinOf(some) })).hamlets[0].keepsakes
    expect(of({ smith: 1 })).toMatchObject({ well: null, garden: null, iron: 1 })
    expect(of({ smith: 1 })?.forge ?? null).not.toBeNull()
    const [one, more, most] = [of({ carrier: 1 }), of({ carrier: 3 }), of({ carrier: 40 })]
    expect([one?.garden, one?.forge]).toEqual([null, null])
    expect(more?.well?.r ?? 0).toBeGreaterThan(one?.well?.r ?? 99)
    expect(most?.well?.r ?? 99).toBeLessThan(10)
    const [first, sixth] = [of({ gardener: 1 }), of({ gardener: 6 })]
    expect(first?.well).toBeNull()
    expect(sixth?.garden?.long ?? 0).toBeGreaterThan(first?.garden?.long ?? 99)
  })

  test('one walks round the well, not through it', () => {
    if (well == null) {
      throw new Error('no well')
    }
    expect(inHomes([rich], well)).toBe(true)
    expect(inHomes([bare], well)).toBe(false)
    expect(overHouse([rich], well)).toBe(true)
  })

  test('keeps both where they are when it grows, and no new house comes on them', () => {
    const small = bakeGround(ask(undefined, { size: 0.005 })).hamlets[0]
    const later = bare.huts.filter((h) => small.huts.every((k) => apart(h, k) > 1))
    expect(later.length).toBeGreaterThan(1)
    const kept = { well: { col: Math.round(later[0].col), row: Math.round(later[0].row), r: 5.5 }, garden: { ...later[1], long: 13, wide: 8, turn: 0, strip: 4, seed: 1 }, forge: null, iron: 0 }
    const [grown] = bakeGround({ ...ask({ [KEY]: kinOf({ carrier: 2, gardener: 3 }) }), known: [{ id: 3, hearth: small.hearth, keepsakes: kept }] }).hamlets
    const now = grown.keepsakes
    if (now?.well == null || now.garden === null) {
      throw new Error('they are gone')
    }
    const { well: ring, garden: bed } = now
    expect(ring).toMatchObject({ col: kept.well.col, row: kept.well.row })
    expect(bed).toMatchObject({ col: kept.garden.col, row: kept.garden.row })
    expect(grown.huts.every((h) => apart(h, ring) > h.r + kept.well.r && clearOf(kept.garden, h, h.r * 0.8) && clearOf(bed, h.out, 0))).toBe(true)
    expect(grown.stone === null || (apart(grown.stone, ring) > STONE.half + 5 && clearOf(bed, grown.stone, 0))).toBe(true)
  })

  test('has his iron on as many doors as it got, and none without', () => {
    expect(count(RICH, SHOD.leaf) - count(BARE, SHOD.leaf)).toBeGreaterThan(20)
  })

  test('draws its water at the well', () => {
    const here = new Here()
    here.ground = RICH
    const folk = new Folk(here, new Tracks())
    folk.arrive(RICH, peopleWith([farming(SPOT)]))
    const [place] = folk.places
    const draws = place.folk.flatMap((who) => Array.from({ length: 60 }, () => errand(who, place))).flat().filter((k) => k.does === 'draw')
    const at = draws.filter((k) => well != null && apart(k.at, well) < well.r + 4)
    expect(at.length).toBeGreaterThan(draws.length / 2)
    expect(at.every((k) => !inHomes([rich], k.at))).toBe(true)
  })

  test('shows them through the sleep, and leaves the well when it falls', () => {
    expect(bakeAges({ ...ask(MANY), ship: { col: 400, row: 300 }, from: { col: 400, row: 300 } }).mats).toContain(SHOD.leaf)
    const { ruins, hamlets } = bakeGround(ask(MANY, {}, true))
    expect(hamlets).toEqual([])
    expect(ruins[0].keepsakes?.well).not.toBeNull()
  })
})
