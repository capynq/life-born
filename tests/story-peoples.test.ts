import { describe, expect, test } from 'bun:test'
import type { WorldPlace } from '../src/app/worldWatch'
import { WORLD_CITY_NAMES, WORLD_CLASS_CODES, WORLD_REGION_COLUMNS, WORLD_ROW_NAMES } from '../src/features/worlds/frame'
import { planetOf } from '../src/features/worlds/script'
import { Near } from '../src/story/land/near/near'
import { Afar } from '../src/story/village/afar'
import { inHomes, overHomes } from '../src/story/village/homes'
import { NO_ID } from '../src/story/hands/things/load'
import { housesOf } from '../src/story/village/lay/houses'
import { apart } from '../src/story/village/lay/lie'
import { rootedOf } from '../src/story/village/lay/stands'
import { Rising } from '../src/story/village/rising'
import { cellsApart } from '../src/story/village/sight'
import type { People } from '../src/story/village/village'
import { AFAR, HEARTH_SEEK, PATIENCE } from '../src/story/village/village.constants'
import { VillageWatch } from '../src/story/village/villageWatch'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import type { DeskAsk } from '../src/story/land/ground/ground'
import { MIDDLE } from '../src/story/land/ground/ground.constants'
import { Here } from '../src/story/land/here'
import { MAP } from '../src/story/land/spot'
import { placeOnGround } from '../src/story/land/spread'
import type { Fall } from '../src/story/land/ports'
import { STAGE } from '../src/systems/civ/config'
import { traitsOf } from '../src/systems/civ/draws'
import { NONE, WORLD } from '../src/systems/world/config'
import { WorldTablesStore } from '../src/worker/worldTables'
import { farming, greenPrep, landing, peopleWith, quietNews, withWorker } from './helpers/storyGround'
import { table } from './helpers/worldHistory'

const SEED = 7
const HOME: WorldPlace = (() => {
  for (let sysId = 1; sysId < 200; sysId++) {
    const planet = planetOf(SEED, sysId, 0)
    if (planet !== undefined) {
      return { sysId, slot: planet.index }
    }
  }
  throw new Error('no system with a planet')
})()

type City = Partial<Record<(typeof WORLD_CITY_NAMES)[number], number>>
type Row = Partial<Record<(typeof WORLD_ROW_NAMES)[number], number>>

const BORN = 5e8
const YEAR = 1e9

/* What the page hears of a world, from the tables the sim sends. */
function told(cities: City[], row: Row = {}) {
  const store = new WorldTablesStore()
  const all: Row = { civ: 3, rec: 3, ...HOME, cls: WORLD_CLASS_CODES.indexOf('temperate'), bits: 1, tempK: 288, era: 2, stage: STAGE.settled, ended: -1, ...row }
  store.rows = Float64Array.from(WORLD_ROW_NAMES, (name) => all[name] ?? 0)
  store.rowsStamp = 1
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS).fill(-1)
  for (let r = 0; r < WORLD.regions; r++) {
    regions[r * WORLD_REGION_COLUMNS] = NONE
  }
  const empty = new Float64Array(0)
  store.detail = { civ: 3, regions, countries: empty, cities: table(cities, WORLD_CITY_NAMES), wars: empty, log: empty }
  store.detailStamp = 1
  const watch = new VillageWatch({ worlds: store, watchWorld: () => undefined }, SEED)
  let now = 0
  const look = (year = YEAR): People | null => {
    let people: People | null = null
    for (let k = 0; k < 30; k++) {
      now += 200
      people = watch.look(HOME, now, { year, bornIn: () => BORN })
    }
    return people
  }
  return { look, watch }
}

/* One town in every region, so that some of them lie on land. */
const everywhere = (city: City): City[] => Array.from({ length: WORLD.regions }, (_, region) => ({ id: region, region, diedAt: -1, size: 0.02, peak: 0.08, eraNow: 1, purpose: 1, ...city }))

describe('the villages are the sim\'s own', () => {
  test('towns that stand are villages; those that fell are ruins, as large as they were, until they have weathered away', () => {
    const stand = told(everywhere({})).look()
    expect(stand?.villages.length).toBeGreaterThan(10)
    expect(stand?.ruins).toEqual([])
    expect(stand?.villages[0]).toMatchObject({ size: 0.02, era: 2, purpose: 1 })
    const { look } = told(everywhere({ diedAt: YEAR - 1000 }))
    const fell = look()
    expect(fell?.villages).toEqual([])
    expect(fell?.ruins.length).toBe(stand?.villages.length ?? -1)
    expect(fell?.ruins[0]).toMatchObject({ size: 0.08, era: 1 })
    expect(look(YEAR + WORLD.ruinFadeYears)?.ruins).toEqual([])
  })

  test('a people that is gone for ever lives nowhere, and what it left still lies there', () => {
    const gone = { stage: STAGE.ended, ended: YEAR - 500 }
    expect(told(everywhere({}), gone).look()).toMatchObject({ villages: [], ruins: [] })
    expect(told(everywhere({ diedAt: YEAR - 500 }), gone).look()?.ruins.length).toBeGreaterThan(10)
  })

  test('nobody under the sea lives on this ground, and a people that only rises has no towns', () => {
    const sea = told(everywhere({ diedAt: YEAR - 500 }).concat(everywhere({})), { cls: WORLD_CLASS_CODES.indexOf('icy-ocean'), bits: 4, tempK: 200 }).look()
    expect(sea).toMatchObject({ villages: [], ruins: [] })
    const { look, watch } = told(everywhere({}), { stage: STAGE.rising })
    expect(look()).toBeNull()
    expect(watch.isKnown(HOME)).toBe(true)
  })

  test('they are as bold as the people was born', () => {
    const { drive, caution } = traitsOf(SEED, 3, BORN)
    expect(drive).not.toBe(caution)
    expect(told(everywhere({})).look()?.lean).toBeCloseTo(drive - caution)
  })
})

describe('a sleep in which a people rises', () => {
  const town = peopleWith([farming(9)])
  function night() {
    const lands = { now: { hamlets: [] as unknown[] }, busy: false, was: null, people: null as People | null }
    const calls: string[] = []
    const rising = new Rising(lands as never)
    const board = { sleep: { asleep: true, rest: () => void calls.push('rest') }, dream: { settled: false } }
    const hear = (seconds: number, over: Parameters<typeof quietNews>[0]): number | null => {
      for (let t = 0; t < seconds; t += 0.1) {
        if (rising.hear(0.1, quietNews(over), board as never).arrived) {
          return t
        }
      }
      return null
    }
    return { lands, calls, board, hear }
  }
  const risen = { arrived: true, peopled: true }

  test('ends when nothing rose at once, and with a people only when he has seen its village', () => {
    expect(night().hear(1, { arrived: true })).toBe(0)
    const { lands, calls, board, hear } = night()
    expect(hear(2, risen)).toBeNull()
    expect(calls).toEqual(['rest'])
    lands.people = town
    lands.now.hamlets.push({})
    expect(hear(4, { ...risen, people: town })).toBeNull()
    board.dream.settled = true
    expect(hear(1, { ...risen, people: town })).toBe(0)
    expect(calls).toEqual(['rest'])
  })

  test('goes on for a while under the mark of those who live elsewhere, and never for ever', () => {
    const far = night()
    far.lands.people = town
    const seconds = far.hear(60, { ...risen, people: town })
    expect(seconds).toBeGreaterThan(PATIENCE.afar - 0.5)
    expect(seconds).toBeLessThan(PATIENCE.afar + 0.5)
    expect(night().hear(60, risen)).toBeLessThan(PATIENCE.waking + 0.5)
    const slow = night()
    slow.lands.people = town
    slow.lands.now.hamlets.push({})
    expect(slow.hear(60, { ...risen, people: town })).toBeLessThan(PATIENCE.raising + 0.5)
  })

  test('is told of the villages only when the ground was made for those who live there now', () => {
    const { lands, board, hear } = night()
    lands.people = peopleWith([farming(9)])
    expect(hear(3, { ...risen, people: town })).toBeNull()
    lands.people = town
    lands.now.hamlets.push({})
    expect(hear(PATIENCE.afar + 1, { ...risen, people: town })).toBeNull()
    board.dream.settled = true
    expect(hear(1, { ...risen, people: town })).toBe(0)
  })

  test('is over the moment he wakes by himself, and the next one begins anew', () => {
    const { board, calls, hear } = night()
    hear(1, risen)
    board.sleep.asleep = false
    expect(hear(0.1, risen)).toBe(0)
    board.sleep.asleep = true
    expect(hear(1, risen)).toBeNull()
    expect(calls).toEqual(['rest', 'rest'])
  })
})

/* A landing where nobody lives, he being out of her. */
function ashore(worker: Parameters<typeof landing>[0]) {
  const on = landing(worker)
  on.go(40, () => on.scene.phase === 'foot')
  expect(on.scene.phase).toBe('foot')
  const { scene } = on
  const board = (): void => {
    on.go(12, () => scene.afoot.pilot.goal === null && scene.phase === 'foot')
    scene.afoot.send(null)
    on.go(20, () => scene.phase === 'aboard')
    on.go(0.3)
    expect(scene.phase).toBe('aboard')
  }
  const spot = scene.here.ground?.spot ?? -1
  return { ...on, board, spot, stands: { col: scene.ship.col, row: scene.ship.row } }
}

const lives = (people: People) => quietNews({ people, peopled: true, lived: true })

describe('the ground she stands on', () => {
  test('grows no village while he walks about; aboard it comes, and neither she nor her ground is moved', () => {
    withWorker((worker) => {
      const { scene, says, go, board, spot, stands, desk } = ashore(worker)
      const asked = desk.grounds.length
      says.news = lives(peopleWith([farming(spot)]))
      go(3)
      expect(desk.grounds.length).toBe(asked)
      expect(scene.here.ground?.hamlets).toEqual([])
      board()
      go(4)
      expect(scene.here.ground?.hamlets.length).toBe(1)
      expect(scene.here.ground?.spot).toBe(spot)
      expect(scene.ship).toMatchObject(stands)
      expect(overHomes(scene.here.ground?.hamlets ?? [], scene.ship)).toBe(false)
      expect(scene.works.homes).toEqual(scene.here.ground?.hamlets ?? [])
      expect(scene.villages.folk.all.length).toBeGreaterThan(3)
    })
  })

  test('is made anew when a town there grows, ages or falls, and for nothing else', () => {
    withWorker((worker) => {
      const { scene, says, go, board, spot, desk } = ashore(worker)
      const now = (people: People): number => {
        const was = desk.grounds.length
        says.news = lives(people)
        go(3)
        return desk.grounds.length - was
      }
      const far = farming((spot + 40) % (MAP.cols * MAP.rows), { id: 9 })
      board()
      expect(now(peopleWith([farming(spot)]))).toBe(1)
      const hearth = scene.here.ground?.hamlets[0].hearth
      expect(now(peopleWith([farming(spot), far]))).toBe(0)
      expect(housesOf(0.0301)).toBe(housesOf(0.03))
      expect(now(peopleWith([farming(spot, { size: 0.0301 })]))).toBe(0)
      expect(now(peopleWith([farming(spot, { size: 0.09 })]))).toBe(1)
      expect(now(peopleWith([farming(spot, { size: 0.09, era: 2 })]))).toBe(1)
      expect(scene.here.ground?.hamlets[0].hearth).toEqual(hearth)
      expect(now(peopleWith([], [farming(spot, { size: 0.09, era: 2 })]))).toBe(1)
      expect(scene.here.ground?.hamlets).toEqual([])
      expect(scene.here.ground?.ruins[0].hearth).toEqual(hearth)
      expect(scene.villages.folk.all).toEqual([])
      expect(now(peopleWith([]))).toBe(1)
      expect(scene.here.ground?.ruins).toEqual([])
    })
  })

  test('keeps her place free of the houses that grow there and of a second village', () => {
    withWorker((worker) => {
      const { scene, says, go, board, spot, desk } = ashore(worker)
      const small = [farming(spot, { size: 0.002 })]
      const grown = [farming(spot, { size: 0.4 })]
      board()
      says.news = lives(peopleWith(small))
      go(3)
      const [first] = scene.here.ground?.hamlets ?? []
      const [large] = bakeGround({ ...desk.grounds[desk.grounds.length - 1], people: peopleWith(grown), known: [first], stood: null }).hamlets
      expect(large.hearth).toEqual(first.hearth)
      const hut = large.huts.find((k) => !first.huts.some((q) => Math.hypot(q.col - k.col, q.row - k.row) < 60)) ?? large.huts[0]
      Object.assign(scene.ship, { col: hut.col, row: hut.row })
      says.news = lives(peopleWith(grown))
      go(3)
      expect(scene.here.ground?.hamlets[0].huts.length).toBeGreaterThan(first.huts.length)
      expect(overHomes(scene.here.ground?.hamlets ?? [], hut)).toBe(false)
      let more = 0
      for (const cell of [spot + 1, spot - 1, spot + 2, spot - 2, spot + MAP.cols, spot - MAP.cols]) {
        says.news = lives(peopleWith([...grown, farming(cell, { id: 8 + (cell - spot) + MAP.cols })]))
        go(3)
        const all = scene.here.ground?.hamlets ?? []
        expect(all.find((k) => k.id === first.id)?.hearth).toEqual(first.hearth)
        for (const { hearth } of all.filter((k) => k.id !== first.id)) {
          more++
          expect(apart(hearth, hut)).toBeGreaterThan(HEARTH_SEEK.berth)
        }
        says.news = lives(peopleWith(grown))
        go(3)
      }
      expect(more).toBeGreaterThan(0)
    })
  }, 60_000)

  test('stays hers when he wakes too early, and the years stop', () => {
    withWorker((worker) => {
      const { scene, says, go, board, input, spot, stands } = ashore(worker)
      board()
      const keys = input as unknown as Record<'fresh' | 'keys', Set<string>>
      keys.fresh.add('Space')
      keys.keys.add('Space')
      go(5)
      expect(scene.board.sleep.asleep).toBe(true)
      expect(says.ran.length).toBe(1)
      says.news = lives(peopleWith([farming(spot)]))
      says.news = { ...says.news, arrived: true }
      go(0.1)
      expect(says.ran).toEqual([says.ran[0], null])
      expect(scene.board.sleep.asleep).toBe(true)
      keys.keys.clear()
      go(0.1)
      expect(scene.board.sleep.asleep).toBe(true)
      keys.fresh.add('Space')
      go(4)
      expect(scene.board.sleep.asleep).toBe(false)
      expect(says.ran.at(-1)).toBeNull()
      expect(scene.phase).toBe('aboard')
      expect(scene.here.ground?.spot).toBe(spot)
      expect(scene.here.ground?.hamlets.length).toBe(1)
      expect(scene.ship).toMatchObject(stands)
    })
  })

  test('takes a sleeper to others over the cloud, by the mark at the edge, and sets her down beside them', () => {
    withWorker((worker) => {
      const { scene, says, go, board, spot, click } = ashore(worker)
      const cell = spot + 18
      says.news = lives(peopleWith([farming(cell)]))
      scene.ports.finds.lore.did('low')
      board()
      go(5)
      const { needs, yard } = scene.works.bench
      yard.things.push({ kind: 'iron', shape: 2, id: NO_ID, col: scene.ship.col + 40, row: scene.ship.row, air: null })
      const plates = needs.hold.length
      const { afar } = scene.villages
      expect(afar.whose?.village?.id).toBe(3)
      expect(afar.foot.x).toBeGreaterThan(scene.w / 2)
      click(afar.foot.x, afar.foot.y)
      go(3, () => scene.phase === 'hop')
      expect(scene.phase).toBe('hop')
      go(60, () => scene.phase === 'down')
      expect(needs.hold.length).toBe(plates + 1)
      go(60, () => scene.phase === 'foot')
      const ground = scene.here.ground
      expect(ground?.spot).toBe(cell)
      expect(ground?.hamlets.length).toBe(1)
      expect(overHomes(ground?.hamlets ?? [], scene.ship)).toBe(false)
      expect(Math.hypot(scene.ship.col - (ground?.hamlets[0].hearth.col ?? 0), scene.ship.row - (ground?.hamlets[0].hearth.row ?? 0))).toBeLessThan(330)
      expect(scene.ship.col === MIDDLE.col && scene.ship.row === MIDDLE.row).toBe(false)
    })
  })
})

describe('word of a new village while the ground is still being made', () => {
  test('is for the next ground, and there and in his dream the old village keeps its place', () => {
    withWorker((worker) => {
      const { scene, says, go, board, spot, desk } = ashore(worker)
      const old = farming(spot)
      says.news = lives(peopleWith([old]))
      scene.begin(scene.fall as Fall)
      says.news = lives(peopleWith([farming(spot, { id: 9, size: 0.4 }), old]))
      const posted: DeskAsk[] = []
      const post = desk.postMessage.bind(desk)
      desk.postMessage = (ask) => {
        posted.push(ask)
        post(ask)
      }
      scene.step(1 / 30)
      expect(scene.here.ground).toBeNull()
      go(40, () => scene.phase === 'foot')
      const [first] = scene.here.ground?.hamlets ?? []
      expect(scene.here.ground?.hamlets.map(({ id }) => id)).toEqual([old.id])
      board()
      go(3)
      const last = posted.filter((ask) => ask.kind === 'ages').at(-1)
      expect(last?.people).toBe(says.news.people)
      expect(last?.known).toEqual([rootedOf(first)])
      expect(last?.known?.[0].hearth).toEqual(first.hearth)
      expect(scene.here.ground?.hamlets.find(({ id }) => id === old.id)?.hearth).toEqual(first.hearth)
    })
  })
})

describe('the mark of those beyond the picture', () => {
  const EMPTY = bakeGround({ prep: greenPrep, cell: 30 * MAP.cols + 60, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
  const SIZE = { w: 720, h: 450 }
  function sees(people: People) {
    const here = new Here()
    here.ground = EMPTY
    Object.assign(here.view, { cx: MIDDLE.col, cy: MIDDLE.row, sx: 360, sy: 225, z: 1 })
    const afar = new Afar(here)
    for (let k = 0; k < 60; k++) {
      afar.step(0.1, people, new Near(), 0, true)
    }
    return { here, afar }
  }

  test('stands on the side they live on, for one that is near and not for a farther one', () => {
    for (const [cols, rows] of [[14, 0], [-14, 0], [0, 9], [0, -9], [-20, 7]]) {
      const cell = EMPTY.spot + cols + rows * MAP.cols
      const { afar: { foot, share, whose } } = sees(peopleWith([farming(EMPTY.spot + 50), farming(cell, { id: 5 })]))
      expect(whose?.village?.id).toBe(5)
      expect(share).toBe(1)
      const at = placeOnGround(EMPTY.spot, cell)
      const [x, y] = [foot.x - SIZE.w / 2, foot.y - SIZE.h / 2]
      const [dx, dy] = [at.col - MIDDLE.col, at.row - MIDDLE.row]
      expect((x * dx + y * dy) / (Math.hypot(x, y) * Math.hypot(dx, dy))).toBeGreaterThan(0.99)
    }
  })

  test('is found by a click on it, and by nothing beside it', () => {
    const { afar } = sees(peopleWith([farming(EMPTY.spot + 14)]))
    expect(afar.hit(afar.foot.x, afar.foot.y)).toBe(true)
    expect(afar.hit(afar.foot.x - AFAR.half * 2, afar.foot.y)).toBe(false)
  })

  test('of others fades before theirs comes, and never leaps', () => {
    const { afar } = sees(peopleWith([farming(EMPTY.spot + 14)]))
    const was = afar.foot.x
    const others = peopleWith([farming(EMPTY.spot - 14, { id: 5 })])
    let { share } = afar
    for (let k = 0; k < 200; k++) {
      const { x } = afar.foot
      afar.step(0.02, others, new Near(), 0, true)
      expect(Math.abs(afar.share - share)).toBeLessThan(0.05)
      expect(afar.foot.x === x || share < 0.05).toBe(true)
      share = afar.share
    }
    expect(afar.foot.x).toBeLessThan(was)
    expect(share).toBe(1)
  })

  test('there is none where nobody lives, nor while a village is to come up on this very ground', () => {
    expect(sees(peopleWith([])).afar.whose).toBeNull()
    expect(cellsApart(EMPTY.spot, EMPTY.spot + 2).cols).toBe(2)
    expect(cellsApart(MAP.cols * 5, MAP.cols * 6 - 1)).toEqual({ cols: 1, rows: 0 })
    expect(sees(peopleWith([farming(EMPTY.spot + 2)])).afar.whose).toBeNull()
  })
})

test('the walls of a village stop a walker, not the open ground between them', () => {
  const { hamlets } = bakeGround({ prep: greenPrep, cell: 30 * MAP.cols + 60, find: true, people: peopleWith([farming(30 * MAP.cols + 60)]), light: { x: 0.9, y: 0.4 }, time: 100, turn: 0 })
  expect(hamlets.length).toBe(1)
  const [{ huts, hearth }] = hamlets
  expect([hearth, ...huts].every((k) => inHomes(hamlets, k))).toBe(true)
  expect(huts.some((k) => inHomes(hamlets, k.out))).toBe(false)
})
