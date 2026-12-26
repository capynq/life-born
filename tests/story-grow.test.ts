import { describe, expect, test } from 'bun:test'
import type { RigPrep } from '../src/render/closeBodyRig'
import { Screen } from '../src/story/base/screen'
import { Input } from '../src/story/flight/input'
import { Flight } from '../src/story/flight/flight'
import { Needs } from '../src/story/flight/needs'
import { GROWTHS, PLACE, RICH } from '../src/story/grow/grow.constants'
import { Growing } from '../src/story/grow/growing'
import { bedsOf, markBy, placeBy, placesOf, type Place } from '../src/story/grow/places'
import { paintBow, paintPlaceOf } from '../src/story/grow/sockets'
import { seenAt } from '../src/story/hands/bench'
import { Finds, noFinds, type GroundKey } from '../src/story/hands/finds'
import { Seam } from '../src/story/hands/weld/seam'
import { Works } from '../src/story/hands/works'
import { lumpsOf } from '../src/story/hands/yard/lumps'
import { furnish, noYard } from '../src/story/hands/yard/yard'
import { WorldMarks } from '../src/story/grow/worldMarks'
import { NO_ID } from '../src/story/hands/things/load'
import { Puffs } from '../src/story/land/craft/puffs'
import { Shuttle } from '../src/story/land/craft/shuttle'
import { bakeGround } from '../src/story/land/ground/bakeGround'
import { groundWorldOf } from '../src/story/land/ground/groundWorld'
import { Here } from '../src/story/land/here'
import { Pilot } from '../src/story/land/pilot/pilot'
import { Tracks } from '../src/story/land/view/tracks'
import { Lore } from '../src/story/lore/lore'
import { newWear, readWear } from '../src/story/paint/shipWear'
import { Scan } from '../src/story/scan/scan'
import { TELLS, WORDS } from '../src/story/scan/scan.constants'
import { Scout } from '../src/story/scan/space/scout'
import { samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import type { GlobeClient } from '../src/story/globes/globeClient'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const DT = 1 / 60
const prep = (cls: 'barren' | 'ocean', seed: number): RigPrep => ({ planet: samplePlanet(cls, seed), cls, starSeed: seed, seedIndex: 1, tempK: 290, look: { ...NEUTRAL_LOOK } })
const PREP = prep('barren', 77)
const ask = { prep: PREP, people: null, cell: 7000, find: true, light: { x: 0.8, y: 0.6 }, time: 100, turn: 0 }
const GROUND = bakeGround(ask)
const KEY: GroundKey = { sysId: 5, slot: 2, moon: -1, spot: GROUND.spot }

function scene(finds = 0) {
  const here = new Here()
  here.ground = GROUND
  const ship = new Shuttle()
  ship.z.put(0)
  const pilot = new Pilot()
  pilot.put({ col: ship.col, row: ship.row + 16 }, null)
  const needs = new Needs()
  const found = new Finds(noFinds({ slot: 2, moon: -1, spot: -1 }))
  for (let k = 0; k < finds; k++) {
    found.lore.note('ground', `thing${k}`)
  }
  const works = new Works({ here, ship, pilot, needs, finds: found, puffs: new Puffs(), tracks: new Tracks(), yard: noYard(), water: () => null, sow: () => undefined, worldOf: () => null, folk: { at: () => null, owed: () => null, ask: () => undefined, refuse: () => undefined, among: () => false, beside: () => false, owedBy: () => null, waiting: () => null, take: () => null, flying: () => [] } })
  works.arrive(GROUND, PREP, KEY)
  const run = (s: number, at: { x: number; y: number; held?: boolean }): void => {
    for (let k = 0; k < s / DT; k++) {
      works.hands.step(DT, { held: false, key: false, pressed: false, wx: 0, wy: 0, ...at })
      if (!works.hands.busy) {
        pilot.step(DT, 0, 0, here, works.blocked)
      }
      works.hands.rest(DT)
    }
  }
  return { here, ship, pilot, needs, works, run, hands: works.hands, lore: found.lore, finds: found, yard: works.bench.yard }
}

describe('what counts as a find', () => {
  test('a kind and a world once each, and only on the ground', () => {
    const lore = new Lore()
    expect(lore.note('sky', 'water')).toBe(true)
    expect(lore.finds).toBe(0)
    expect([lore.note('ground', 'water'), lore.note('ground', 'water')]).toEqual([true, false])
    expect([lore.noteWorld('5/2/-1'), lore.noteWorld('5/2/-1'), lore.noteWorld('5/2/0')]).toEqual([true, false, true])
    expect(lore.finds).toBe(3)
    const again = new Lore()
    again.restore(lore.state)
    expect(again.finds).toBe(3)
    again.restore({ kinds: ['ground/iron'], acts: {} })
    expect(again.finds).toBe(1)
  })

  test('the empty socket shows the world of the piece she grows next, but not on the ground where it lies', () => {
    const { works, hands, needs } = scene(2)
    const asked: string[] = []
    works.bench.worldOf = (limb) => (asked.push(limb), null)
    const growing = new Growing(works.bench, hands)
    expect(growing.sockets?.world).toBeUndefined()
    needs.grown.grow('eye')
    growing.sockets?.world?.()
    expect(asked).toEqual(['jump'])
  })

  test('each flies to her as a spark, and is seen in its socket when it is there', () => {
    const { works, hands } = scene(2)
    const growing = new Growing(works.bench, hands)
    growing.found({ x: 40, y: 10 }, 'iron')
    expect(growing.sockets).toMatchObject({ all: GROWTHS.eye.finds, full: 2, has: false })
    for (let k = 0; k < 4 / DT; k++) {
      growing.step(DT, true)
    }
    expect(growing.sockets?.full).toBe(4)
    growing.found({ x: 40, y: 10 }, 'iron')
    expect(growing.sparks.count).toBe(0)
  })

  test('and her world is seen in the socket, but not where she lies before him', () => {
    const { works, hands, yard } = scene(2)
    const growing = new Growing(works.bench, hands)
    expect(yard.wreck).not.toBeNull()
    expect(growing.sockets?.world).toBeUndefined()
    yard.wreck = null
    expect(growing.sockets?.world).toBeDefined()
  })
})

describe('the lens of the old ship', () => {
  test('lies by the wreck, and she keeps it until enough is found out', () => {
    const { hands, needs, lore, yard, works } = scene()
    const lens = yard.things.find((k) => k.kind === 'lens')
    expect(lens).toBeDefined()
    expect(hands.spots.open('lens')).toEqual([])
    hands.hold.keep({ kind: 'lens', shape: 0, id: lens!.id })
    expect(needs.grown.pieces).toEqual(['lens'])
    hands.hold.offer()
    expect(needs.grown.pieces).toEqual(['lens'])
    for (let k = 0; k < GROWTHS.eye.finds; k++) {
      lore.note('ground', `thing${k}`)
    }
    expect(hands.spots.open('lens')).toEqual(['eye'])
    hands.hold.offer()
    expect(needs.grown.pieces).toEqual([])
    expect(works.bench.yard.things.filter((k) => k.kind === 'lens' && k.out === true).length).toBe(1)
  })

  test('set on her nose and welded all round it is her eye', () => {
    const { hands, needs, pilot, run } = scene(GROWTHS.eye.finds)
    hands.held.item = { kind: 'lens', shape: 0, id: 900 }
    pilot.put(hands.spots.stand('eye'), null)
    const at = hands.spots.at('eye')
    hands.press(at.x, at.y, false)
    run(1.5, at)
    const [seam] = hands.spots.seams
    expect(seam.part).toBe('eye')
    expect(needs.grown.has('eye')).toBe(false)
    hands.press(at.x, at.y, false)
    run(0.3, { ...at, held: true })
    for (let k = 0; k < 120; k++) {
      const a = (k / 40) * Math.PI * 2
      run(0.09, { x: at.x + Math.cos(a) * 9, y: at.y + Math.sin(a) * 5, held: true })
    }
    expect(seam.left).toBe(0)
    expect(needs.grown.has('eye')).toBe(true)
    expect(needs.grown.next).toBe('jump')
    const again = new Needs()
    again.restore(needs.state)
    expect(again.grown.has('eye')).toBe(true)
  })

  test('her own nose shows what it will be, with its sockets, until it is there', () => {
    const { works, here, hands, needs } = scene(3)
    const scan = new Scan(works)
    scan.arrive(GROUND, PREP)
    const at = hands.spots.at('eye')
    const look = (): string | undefined => {
      for (let k = 0; k < 30; k++) {
        scan.step(DT, { x: at.x + 20, y: at.y + 25, dir: 0, aim: at, reach: 120 })
      }
      return scan.sight?.id
    }
    expect(look()).toBe('own-eye')
    expect(scan.sight?.sockets).toMatchObject({ all: 6, full: 3, has: false })
    needs.grown.grow('eye')
    expect(look()).not.toBe('own-eye')
    expect(here.ground).toBe(GROUND)
  })
})

describe('the lens is never lost', () => {
  const inArms = (finds = 0) => {
    const s = scene(finds)
    const lens = s.yard.things.find((k) => k.kind === 'lens')!
    s.hands.loose.drop(lens)
    s.finds.take(KEY, lens.id)
    s.hands.held.raise(lens, 0, 0)
    return s
  }
  const lies = (s: ReturnType<typeof scene>): number => s.works.bench.yard.things.filter((k) => k.kind === 'lens').length

  test('in his arms, in the air, lying about and in an open seam it is hers', () => {
    const s = inArms(GROWTHS.eye.finds)
    expect(s.hands.pieces).toEqual(['lens'])
    s.hands.held.empty()
    s.hands.loose.toss({ kind: 'lens', shape: 0, id: NO_ID }, { col: s.pilot.col + 70, row: s.pilot.row + 20 }, { z: 9, vc: 0, vr: 0, vz: 0 })
    expect(s.hands.pieces).toEqual(['lens'])
    s.run(2, { x: -999, y: -999 })
    expect(s.yard.things.some((k) => k.kind === 'lens' && k.air === null)).toBe(true)
    expect(s.hands.pieces).toEqual(['lens'])
    s.works.leave()
    expect(s.needs.grown.pieces).toEqual(['lens'])
    s.needs.grown.pieces.length = 0
    expect(s.hands.spots.open('lens')).toEqual(['eye'])
    s.hands.spots.seams.push(new Seam('eye', { kind: 'lens', shape: 0, id: NO_ID }))
    expect(s.hands.spots.open('lens')).toEqual([])
    expect(s.hands.pieces).toEqual(['lens'])
    s.works.leave()
    expect(s.needs.grown.pieces).toEqual(['lens'])
  })

  test('taken, it does not lie there again; lost in any other way, it does', () => {
    const s = inArms()
    s.works.leave()
    s.works.arrive(GROUND, PREP, KEY)
    expect(lies(s)).toBe(0)
    s.needs.grown.pieces.length = 0
    s.works.leave()
    s.works.arrive(GROUND, PREP, KEY)
    expect(lies(s)).toBe(1)
    s.needs.grown.grow('eye')
    s.works.leave()
    s.works.arrive(GROUND, PREP, KEY)
    expect(lies(s)).toBe(0)
  })

  test('set down on its own ground it lies there still', () => {
    const s = inArms()
    s.hands.press(s.hands.held.at.x, s.hands.held.at.y, false)
    s.run(3, { x: s.hands.held.at.x, y: s.hands.held.at.y })
    expect(s.hands.held.item).toBeNull()
    s.works.leave()
    s.works.arrive(GROUND, PREP, KEY)
    expect(lies(s) + s.needs.grown.pieces.length).toBe(1)
  })

  test('due, it comes out with him as he climbs down, and what he does not use goes back in with him', () => {
    const s = scene(GROWTHS.eye.finds)
    s.yard.things.length = 0
    s.needs.grown.pieces.push('lens')
    s.hands.hold.unload()
    expect([s.needs.grown.pieces.length, lies(s)]).toEqual([0, 1])
    s.run(2, { x: -999, y: -999 })
    s.hands.hold.gather()
    s.run(2, { x: -999, y: -999 })
    expect(s.needs.grown.pieces).toEqual(['lens'])
  })

  test('with the last find it is handed out to one who stands there', () => {
    const s = scene(GROWTHS.eye.finds)
    s.yard.things.length = 0
    s.needs.grown.pieces.push('lens')
    const growing = new Growing(s.works.bench, s.hands)
    growing.step(DT, false)
    expect(lies(s)).toBe(0)
    growing.step(DT, true)
    expect(lies(s)).toBe(1)
  })

  test('it lies on dry open ground, whatever her world', () => {
    for (const seed of [1, 2]) {
      const p = prep('ocean', seed)
      for (const cell of bedsOf(groundWorldOf(p, 0)).slice(0, 4).filter((_, k) => (k === 0) === (seed === 1))) {
        const g = bakeGround({ ...ask, prep: p, cell, home: cell })
        const key = { ...KEY, spot: g.spot }
        const lens = furnish(g, p, key, new Finds(noFinds({ slot: 2, moon: -1, spot: g.spot })), new Needs().grown).things.find((k) => k.kind === 'lens')!
        expect(g.wet[lens.row * g.w + lens.col]).toBe(0)
      }
    }
  })
})

test('what the glass reads on a ground is a find, and so is the old ship once she is known', () => {
  const s = scene()
  const scan = new Scan(s.works)
  scan.arrive(GROUND, PREP)
  const iron = s.yard.things.find((k) => k.kind === 'iron')!
  const aim = { x: iron.col, y: seenAt(s.here, iron) - 2 }
  for (let k = 0; k < (TELLS.part + 0.3) / DT; k++) {
    scan.step(DT, { x: aim.x + 20, y: aim.y + 14, dir: 0, aim, reach: 120 })
  }
  expect(s.lore.read(WORDS.iron)).toBe(true)
  expect(s.lore.finds).toBe(2)
  scan.whole = TELLS.first
  scan.step(DT, null)
  expect([s.finds.known, s.lore.read(WORDS.ship), s.lore.finds]).toEqual([true, true, 3])
})

test('her eye is seen on her once she has it', () => {
  const needs = new Needs()
  expect(readWear(newWear(), needs).eye).toBe(false)
  needs.grown.grow('eye')
  expect(readWear(newWear(), needs).eye).toBe(true)
})

describe('marks on the disc of a world', () => {
  test('are seen with the eye only, and only on a world she has read', () => {
    const { frame, seed } = openAge600()
    const flight = new Flight(flownSystem(firstStar(frame, seed)), new Needs())
    const { system } = flight
    const w = system.worlds[0]
    flight.berth(w, 720, 450)
    const spots = Array.from({ length: 60 }, (_, k) => ({ kind: 'iron' as const, cell: 2000 + k * 97 }))
    const globes = { placesOn: (id: number) => (id === w.id ? spots : []), turnOf: () => 0 } as unknown as GlobeClient
    const drawn = (eye: boolean, read: boolean): boolean => {
      const finds = new Finds(noFinds(null))
      flight.needs.grown.restore({ limbs: eye ? ['eye'] : [], pieces: [] })
      if (read) {
        finds.scan(system.facts.planets[w.planet].slot, w.moon)
      }
      const marks = new WorldMarks(flight, globes, finds, 600)
      const p = new Screen()
      p.size(720, 450, false)
      for (let k = 0; k < 3 / DT; k++) {
        marks.step(DT)
      }
      marks.paint(p)
      return p.px32.some((c) => c !== 0xff000000)
    }
    expect([drawn(true, true), drawn(false, true), drawn(true, false)]).toEqual([true, false, false])
  })

  test('where one of iron is, more of it lies', () => {
    const p = prep('barren', 77)
    const none = new Finds(noFinds(null))
    const n = (holds: 'iron' | null): number => furnish({ ...GROUND, holds }, p, KEY, none, new Needs().grown).things.length
    expect([n(null), n('iron')]).toEqual([lumpsOf(p, GROUND.airless), lumpsOf(p, GROUND.airless) + RICH])
  })

  test('on the world of the old ship a click by water comes down by the water, one by her or by nothing at her', () => {
    const p = prep('ocean', 31)
    const world = groundWorldOf(p, 0)
    const { cols } = world.surface
    const places = placesOf(world, p)
    const water = places.find((k) => k.kind === 'water')!
    const home = bedsOf(world).find((c) => placeBy(places, c, cols) === null)!
    const spot = (cell: number, marks = true): number => bakeGround({ ...ask, prep: p, cell, marks, home, light: { x: 1, y: 0 }, time: 0 }).spot
    expect([spot(water.cell + 1), spot(water.cell + 1, false), spot(home)]).toEqual([water.cell, home, home])
  })

  test('lie at the same places for the globe and the ground, whatever the season', () => {
    for (const p of [PREP, prep('ocean', 31), prep('ocean', 8)]) {
      const a = placesOf(groundWorldOf(p, 0), p)
      expect(a.length).toBeGreaterThan(0)
      expect(placesOf(groundWorldOf(p, 0), p)).toEqual(a)
      expect(placesOf(groundWorldOf(p, 1), p).filter((k) => k.kind === 'iron')).toEqual(a.filter((k) => k.kind === 'iron'))
    }
  })

  test('a click by one comes down on it, and there is more iron', () => {
    const world = groundWorldOf(PREP, 0)
    const { cols } = world.surface
    const [iron] = placesOf(world, PREP).filter((k) => k.kind === 'iron')
    expect(placeBy([iron], iron.cell + 2, cols)).toEqual(iron)
    expect(placeBy([iron], iron.cell + PLACE.near + 1, cols)).toBeNull()
    const there = bakeGround({ ...ask, cell: iron.cell + 2, marks: true })
    expect([there.spot, there.holds]).toEqual([iron.cell, 'iron'])
    expect(bakeGround({ ...ask, cell: iron.cell + 2, marks: true, home: 5000 }).spot).toBe(iron.cell)
    expect(bakeGround({ ...ask, cell: iron.cell + 2, home: 5000 }).spot).toBe(5000)
  })
})

test('a click comes down by a mark unless home lies as near', () => {
  const cols = 100
  const at = (col: number, row = 20): number => row * cols + col
  const places: Place[] = [{ kind: 'iron', cell: at(50) }, { kind: 'water', cell: at(1) }]
  const from = (cell: number, home: number | null): number | null => markBy(places, cell, cols, home)
  expect([from(at(52), null), from(at(52), at(55)), from(at(52), at(52, 23))]).toEqual([at(50), at(50), at(50)])
  expect([from(at(52), at(53)), from(at(52), at(54)), from(at(52), at(52))]).toEqual([null, null, null])
  expect([from(at(98), at(94)), from(at(98), at(96)), from(at(30), null)]).toEqual([at(1), null, null])
})

test('her light in space goes further with her eye', () => {
  const { frame, seed } = openAge600()
  const needs = new Needs()
  const flight = new Flight(flownSystem(firstStar(frame, seed)), needs)
  const scout = new Scout(flight, new Input(new EventTarget() as never as HTMLElement, () => 1), new Finds(noFinds(null)))
  const weak = scout.share
  needs.grown.grow('eye')
  expect(scout.share).toBeGreaterThan(weak * 1.5)
})

test('sockets and the piece are drawn', () => {
  const p = new Screen()
  p.size(120, 90, false)
  const s = { all: 6, full: 3, piece: 'lens', has: true } as const
  expect(() => {
    paintBow(p, s, { x: 60, y: 40, r: 20 }, 1, 1)
    paintPlaceOf(p, s, 60, 40, 1, 1)
    paintPlaceOf(p, { ...s, has: false }, 60, 40, 1, 1)
  }).not.toThrow()
})

test('the sockets over her stay in the picture wherever she stands', () => {
  const { works, hands, here, lore } = scene(2)
  const growing = new Growing(works.bench, hands)
  hands.held.item = { kind: 'lens', shape: 0, id: 900 }
  expect(lore.finds).toBe(2)
  const p = new Screen()
  p.size(200, 160, false)
  const at = hands.spots.at('eye')
  for (const [x, y] of [[100, 4], [-40, 80], [260, 80], [100, 220]]) {
    here.view.cx += here.x(at.x) - x
    here.view.cy += here.flat(at.y) - y
    p.px32.fill(0xff000000)
    growing.paint(p, false)
    const edge = Array.from(p.px32.entries()).filter(([o, c]) => c !== 0xff000000 && (o % 200 === 0 || o % 200 === 199 || o < 200 || o >= 159 * 200))
    expect(p.px32.some((c) => c !== 0xff000000)).toBe(true)
    expect(edge).toEqual([])
  }
})
