import { describe, expect, test } from 'bun:test'
import { Needs } from '../src/story/flight/needs'
import { Finds, noFinds } from '../src/story/hands/finds'
import { NO_ID, type Thing } from '../src/story/hands/things/load'
import { Works } from '../src/story/hands/works'
import { furnish, noYard } from '../src/story/hands/yard/yard'
import { Screen } from '../src/story/base/screen'
import { HOMES } from '../src/story/land/aboard/aboard.constants'
import { bakeAges } from '../src/story/land/aboard/ages/bakeAges'
import { Dream } from '../src/story/land/aboard/dream'
import { Page } from '../src/story/land/aboard/view/page'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { FORE, FRAME, MIDDLE } from '../src/story/land/ground/ground.constants'
import type { Ground } from '../src/story/land/ground/ground'
import { Here, type Cell } from '../src/story/land/here'
import type { Lands } from '../src/story/land/lands'
import { Pilot } from '../src/story/land/pilot/pilot'
import { MAP } from '../src/story/land/spot'
import { Tracks } from '../src/story/land/view/tracks'
import { flameAt } from '../src/story/village/folk/fires'
import type { Guests } from '../src/story/village/folk/day/day'
import { Folk } from '../src/story/village/folk/folk'
import { Giftbook } from '../src/story/village/gifts'
import { overHomes } from '../src/story/village/homes'
import type { Hamlet, Hut } from '../src/story/village/village'
import { Villages } from '../src/story/village/villages'
import { farming, greenPrep, peopleWith } from './helpers/storyGround'
import { guestsOf, keptOf, noFolk, tableOf } from './helpers/storyFolk'

const SPOT = 30 * MAP.cols + 60
const PEOPLE = peopleWith([farming(SPOT)])
const ASK = { prep: greenPrep, cell: SPOT, find: false, people: PEOPLE, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 }
const GROUND = bakeGround(ASK)
const HOME = GROUND.hamlets[0]
const KEY = { sysId: 1, slot: 1, moon: -1, spot: SPOT }
/* The same land made once more, as when the world has grown warmer. */
const again = (): Ground => ({ ...GROUND, hamlets: structuredClone(GROUND.hamlets) })
const AWAY = { col: HOME.hearth.col, row: HOME.hearth.row + 900 }

/* A people who keep away from strangers. */
const SHY = { ...PEOPLE, lean: -0.7 }

function living(people = PEOPLE) {
  const here = new Here()
  here.ground = GROUND
  const folk = new Folk(here, new Tracks())
  folk.arrive(GROUND, people)
  const go = (seconds: number, given: Partial<Guests> = {}, until: () => boolean = () => false): void => {
    for (let t = 0; t < seconds && !until(); t += 0.05) {
      folk.step(0.05, guestsOf(AWAY, given))
    }
  }
  return { here, folk, go }
}

/* All there is to do with one's hands on that ground. */
function worksOn(here: Here): Works {
  return new Works({ here, ship: new Shuttle(), pilot: new Pilot(), needs: new Needs(), finds: new Finds(noFinds(null)), puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: noFolk() })
}

describe('a land that is made anew before his eyes', () => {
  const pilot = { col: HOME.hearth.col + 4, row: HOME.hearth.row + 60 * FORE }

  test('leaves everyone where he is, and a gift on its way comes to him', () => {
    const { here, folk, go } = living(SHY)
    const { given, table } = tableOf([{ col: pilot.col + 20, row: pilot.row, kind: 'water', shape: 0, id: NO_ID, air: null, laid: true }])
    const guests = { pilot, table }
    const next = (): void => {
      here.ground = again()
      const were = folk.all.map(({ col, row, hidden, does }) => ({ col, row, hidden, does }))
      const [{ folk: who, boats }] = folk.places
      folk.arrive(here.ground, SHY)
      expect(folk.places[0].folk).toEqual(who)
      expect(folk.places[0].boats).toBe(boats)
      expect(folk.places[0].hamlet).toBe(here.ground.hamlets[0])
      expect(folk.all.every((k) => k.home.hamlet === here.ground?.hamlets[0] && here.ground.hamlets[0].huts.includes(k.home.hut))).toBe(true)
      expect(folk.all.map(({ col, row, hidden, does }) => ({ col, row, hidden, does }))).toEqual(were)
    }
    go(60, guests, () => folk.all.some((k) => k.bears?.kind === 'water'))
    next()
    go(60, guests, () => folk.all.some((k) => k.bears !== null && k.bears.kind !== 'water'))
    next()
    go(40, guests)
    expect(folk.places[0].memory.kept.map((k) => k.role)).toEqual(['carrier'])
    expect(given).toHaveLength(1)
  })

  test('keeps what a village thinks of him, and so does another ground he comes back from', () => {
    const { folk } = living()
    folk.places[0].memory.trust = 0.4
    folk.arrive(again(), PEOPLE)
    expect(folk.places[0].memory.trust).toBe(0.4)
    folk.leave()
    folk.arrive(GROUND, PEOPLE)
    expect(folk.places[0].memory.trust).toBe(0.4)
  })

  test('leaves those he made someone what they are', () => {
    const { here, folk } = living()
    const who = folk.all.filter((k) => !k.looks.child).slice(0, 2)
    folk.places[0].memory.kept.push(keptOf('smith', who[0].id), keptOf('gardener', who[1].id))
    here.ground = again()
    folk.arrive(here.ground, PEOPLE)
    expect(folk.all.filter((k) => k.role !== null).map((k) => [k.id, k.role])).toEqual([[who[0].id, 'smith'], [who[1].id, 'gardener']])
  })
})

describe('what lies about where they build', () => {
  const over = (hut: Hut, at: Cell): Hamlet[] => [{ ...HOME, hearth: { col: at.col + 200, row: at.row }, stone: null, plots: [], huts: [{ ...hut, col: at.col, row: at.row }] }]

  test('is not strewn under their houses', () => {
    const bare = furnish({ ...GROUND, hamlets: [] }, greenPrep, KEY, new Finds(noFinds(null)), new Needs().grown).things
    expect(bare.length).toBeGreaterThan(0)
    const hamlets = over(HOME.huts[0], bare[0])
    const { things } = furnish({ ...GROUND, hamlets }, greenPrep, KEY, new Finds(noFinds(null)), new Needs().grown)
    expect(things.length).toBeGreaterThan(0)
    expect(things.some((k) => overHomes(hamlets, k))).toBe(false)
  })

  test('is found before the walls of a house that came over it, on dry land, and the rest stays', () => {
    const here = new Here()
    here.ground = GROUND
    const works = worksOn(here)
    works.arrive({ ...GROUND, hamlets: [] }, greenPrep, KEY)
    const iron: Thing = { kind: 'iron', shape: 1, id: NO_ID, col: HOME.huts[0].col + 2, row: HOME.huts[0].row, air: null }
    const free: Thing = { ...iron, ...HOME.huts[0].out, row: HOME.huts[0].out.row + 40 }
    const lay = { col: free.col, row: free.row }
    works.bench.yard.things.push(iron, free)
    works.rebuilt([{ ...HOME, huts: [HOME.huts[0]] }])
    expect(works.blocked(iron.col, iron.row)).toBe(false)
    expect(here.wet(iron.col, iron.row)).toBe(0)
    expect(Math.hypot(iron.col - HOME.huts[0].col, iron.row - HOME.huts[0].row)).toBeLessThan(HOME.huts[0].r + 20)
    expect(free).toMatchObject(lay)
  })
})

describe('a sleep beside a village', () => {
  const here = new Here()
  here.ground = GROUND
  Object.assign(here.view, { cx: HOME.hearth.col, cy: HOME.hearth.row, sx: 160, sy: 100, z: 1 })
  const villagesOf = (calm: boolean): Villages => {
    const all = new Villages(here, new Tracks(), { people: PEOPLE, gifts: new Giftbook() } as unknown as Lands, () => undefined, { calm })
    all.arrive(GROUND)
    return all
  }

  test('takes what lay there for him, and all come out of their doors when he wakes', () => {
    const all = villagesOf(false)
    const laid = tableOf([{ col: 1, row: 1, kind: 'water', shape: 0, id: NO_ID, air: null }])
    const guests: Guests = guestsOf(AWAY, { table: laid.table })
    const step = (share: number): void => all.step(0.05, guests, { share } as Dream, share > 0)
    step(0)
    step(0.5)
    expect(laid.table.laid).toHaveLength(1)
    step(1)
    expect(laid.table.laid).toHaveLength(0)
    expect(all.folk.all.every((k) => k.hidden)).toBe(false)
    step(0.9)
    expect(all.folk.all.every((k) => k.hidden)).toBe(true)
  })

  test('its fires never flicker, and burn slower for one who wants a calm picture', () => {
    for (const across of [0, 0.4, -0.7]) {
      let turns = 0
      let rose = false
      for (let k = 1; k < 1200; k++) {
        const up = flameAt(across, k / 120, 5) > flameAt(across, (k - 1) / 120, 5)
        turns += up !== rose ? 1 : 0
        rose = up
      }
      expect(turns / 10).toBeLessThanOrEqual(3.1)
    }
    const moved = (calm: boolean): number => {
      const all = villagesOf(calm)
      const fire = (t: number): Uint32Array => {
        const p = new Screen()
        p.size(320, 200, false)
        all.standing(p, t, { share: 1, homes: 1 } as Dream).forEach((k) => k.paint())
        return p.px32.slice()
      }
      let sum = 0
      for (let t = 0; t < 4; t += 0.5) {
        const [a, b] = [fire(t), fire(t + 0.1)]
        sum += a.reduce((n, v, o) => n + (v === b[o] ? 0 : 1), 0)
      }
      return sum
    }
    const wild = moved(false)
    expect(wild).toBeGreaterThan(100)
    expect(moved(true)).toBeLessThan(wild * 0.6)
  })

  test('lets him see the grown village for a moment before he is woken', () => {
    const dream = new Dream(true)
    dream.take(bakeAges({ ...ASK, ship: MIDDLE, from: MIDDLE }))
    let stood = 0
    for (let t = 0; t < 120 && !dream.settled; t += 0.05) {
      dream.step(0.05, true, 288, 9999)
      stood += dream.homes >= 1 ? 0.05 : 0
    }
    expect(dream.settled).toBe(true)
    expect(stood).toBeGreaterThan(HOMES.beat - 0.1)
  })
})

test('a picture of the sleep is laid in two turns, and in four while two lie over each other', () => {
  const p = new Screen()
  p.size(320, 200, false)
  const view = { cx: FRAME.w / 2, cy: FRAME.h / 2, sx: 160, sy: 100, z: 1 }
  const turns = (over: boolean): number[] => {
    const page = new Page()
    return Array.from({ length: 6 }, () => {
      page.look(p, view, over)
      const due = page.turn
      page.over(p, view, 1)
      return due < 0 ? -1 : due
    })
  }
  const one = turns(false)
  const two = turns(true)
  expect(one[0]).toBe(-1)
  expect(new Set(one.slice(1)).size).toBe(2)
  expect(new Set(two.slice(1)).size).toBe(4)
})
