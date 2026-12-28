import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { CHART } from '../src/story/dash/chart/chart.constants'
import { SILL } from '../src/story/dash/dash.constants'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Finds, noFinds } from '../src/story/hands/finds'
import { Lore } from '../src/story/lore/lore'
import { gasOf } from '../src/story/system/gas'
import { STAGE } from '../src/story/hints/film/film.constants'
import { Answers } from '../src/story/map/told/answers'
import { READING, REACH } from '../src/story/map/map.constants'
import { noMarks, type StarNote } from '../src/story/map/stars/chart'
import { marksFrom, noteOf, toldAt } from '../src/story/map/stars/noted'
import type { Light } from '../src/story/map/stars/reach'
import { AT_ONCE, KEEPS, MOVES, ORDER, STAND } from '../src/story/rounds/rounds.constants'
import { isWorth, toldOf, waterOf } from '../src/story/rounds/facts'
import { keyOf, OPEN, type Told } from '../src/story/rounds/told'
import { breathOf, halfOf, paintRounds } from '../src/story/rounds/paintRounds'
import { bodyOf, rimOf, ringed, roomBy } from '../src/story/rounds/room'
import { partOf, TELLS } from '../src/story/scan/scan.constants'
import { spaceSights, worldOf } from '../src/story/scan/space/spaceSights'
import { hopeOf, type Hoped } from '../src/story/system/sown'
import type { World } from '../src/story/system/storySystem'
import { HIGH } from '../src/story/flight/ship.constants'
import type { Ship } from '../src/story/flight/ship'
import { Camera } from '../src/story/view/camera'
import { sheetAt } from '../src/story/hints/film/reel'
import type { Body } from '../src/story/hints/near/clear'
import { boxOf } from '../src/story/hints/paintHints'
import { mapCues, mapHolds } from '../src/story/map/mapCues'
import { readable } from '../src/story/map/stars/pointed'
import type { Standing } from '../src/story/map/stars/standing'
import { clearOf, TAKEN } from '../src/story/view/clear'
import { SIGN } from '../src/story/wish/sign'
import { PLACE } from '../src/story/wish/wish.constants'
import { LAND_RUNG } from '../src/surface/lifeGate'
import { RIPENS } from '../src/story/system/turn.constants'
import type { ActRow } from '../src/systems/acts'
import type { PlanetClass } from '../src/systems/types'
import { ofSeed, out } from './helpers/firstFlight'
import { stayOf } from './helpers/postRig'
import { standInPage, type Rig } from './helpers/storyRig'

let leave: () => void = () => undefined
let r: Rig
beforeAll(() => {
  leave = standInPage()
  r = out(ofSeed(0))
})
afterAll(() => leave())

const system = () => stayOf(r).scene.flight.system
const tells = (w: World, house = false) => toldOf(w, rigPrepsOf(system())[w.id].prep, house, false)
const isSure = (told: Told): boolean => ORDER.every((k) => told[k] !== null)
/* The pictures of a wide window, a small and a narrow one. */
const PICTURES = [{ w: 720, h: 450 }, { w: 480, h: 400 }, { w: 380, h: 420 }] as const
const meet = (a: Body, b: Body): boolean => a.x - a.half < b.x + b.half && a.x + a.half > b.x - b.half && a.y - a.high < b.y && a.y > b.y - b.high
const planets = (): World[] => system().worlds.filter((w) => w.moon < 0)

describe('a look settles something', () => {
  test('whatever the world, each of the three rounds is full or crossed out after it', () => {
    for (const w of system().worlds) {
      expect(isSure(tells(w))).toBe(true)
    }
    expect([isSure(OPEN), new Set(planets().map((w) => keyOf(tells(w)))).size > 1]).toEqual([false, true])
  })

  test('a lake that is seen on a dry world is water', () => {
    const dry = planets().find((w) => w.gas === 0 && !tells(w).water)!
    expect(toldOf(dry, rigPrepsOf(system())[dry.id].prep, false, true)).toEqual({ ...tells(dry), water: true })
  })

  test('water is what lies open on it: seas are seen from afar, lakes only on its own map, and life alone is none', () => {
    const at = (cls: PlanetClass, lakes: boolean | null, more = {}): boolean | null => waterOf({ gas: 0, cls, moon: -1, ...more }, lakes)
    expect((['ocean', 'temperate'] as const).map((k) => at(k, null))).toEqual([true, true])
    expect((['desert', 'frozen', 'icy-ocean'] as const).flatMap((k) => [at(k, null), at(k, false), at(k, true)])).toEqual([null, false, true, null, false, true, null, false, true])
    expect((['barren', 'lava', 'greenhouse'] as const).map((k) => at(k, null))).toEqual([false, false, false])
    expect([at('desert', null, { gas: 1 }), at('desert', null, { moon: 0 })]).toEqual([false, false])
  })

  test('her light, the star map and his wish say the same of the water of every world', () => {
    const { cradle, since } = stayOf(r)
    const facts = { ...system().facts, planets: system().facts.planets.filter((p) => p.state.cls !== 'ocean' && p.state.cls !== 'temperate') }
    const finds = new Finds(noFinds(null), new Lore())
    facts.planets.forEach(({ slot }) => finds.scan(slot, -1))
    const seen = (lakes: boolean | null): StarNote => noteOf({ cradle, since, turn: null, facts, finds, dead: false, year: 9, on: -1, peopled: () => false, lakes: () => lakes }, undefined)
    const all = (lakes: boolean | null): (boolean | null)[] => facts.planets.map((p) => waterOf({ gas: gasOf(p.spec), cls: p.state.cls, moon: -1 }, lakes))
    const far = all(null).includes(null) ? null : false
    expect(marksFrom(facts, false).water).toBe(far)
    expect([null, false, true].map((lakes) => toldAt(seen(lakes)).water)).toEqual([far, false, all(true).includes(true)])
  })

  test('a world of gas has none of it, and says what it has instead; a people lives in a house', () => {
    const gas = planets().find((w) => w.gas > 0)!
    expect(ORDER.map((k) => tells(gas)[k])).toEqual([false, false, false])
    expect([tells(gas).more, isWorth(gas)]).toEqual(['gas', false])
    const mild = planets().find((w) => w.cls === 'temperate')!
    expect([tells(mild).water, tells(mild).house, tells(mild, true).house, isWorth(mild)]).toEqual([true, false, true, true])
  })

  test('where nothing is to be found out it answers at once', () => {
    const { flight } = stayOf(r).scene
    const sights = spaceSights(flight, { x: 0, y: 0, dir: 0, aim: null, reach: Infinity })
    for (const w of planets()) {
      const sight = sights.find((k) => worldOf(system(), k) === w)
      if (sight !== undefined) {
        expect(partOf(sight)).toBe(isWorth(w) ? TELLS.part : AT_ONCE)
      }
    }
  })

  test('what he knows of it stands by it for good, and in the picture of his wish for a while', () => {
    const { scene: { rounds }, finds } = stayOf(r)
    const w = planets().find((k) => k.cls === 'temperate')!
    expect([rounds!.told(w), rounds!.shown]).toEqual([OPEN, OPEN])
    finds.scan(system().facts.planets[w.planet].slot, w.moon)
    rounds!.step(0.1, w)
    expect([isSure(rounds!.told(w)), isSure(rounds!.shown)]).toEqual([true, true])
    for (let t = 0; t < KEEPS * 2; t += 0.1) {
      rounds!.step(0.1, null)
    }
    expect([isSure(rounds!.told(w)), rounds!.shown]).toEqual([true, OPEN])
  })

  test('there, not there and not known look different, at both sizes', () => {
    const paint = (told: Parameters<typeof paintRounds>[1], size: number): string => {
      const s = new Screen()
      s.size(120, 60, false)
      paintRounds(s, told, { x: 60, y: 30, size, a: 1 })
      return s.px32.join()
    }
    const none = { water: false, leaf: false, house: false, more: null }
    for (const size of [0, 1]) {
      expect(new Set([OPEN, none, { ...none, water: true }, { ...none, leaf: true }, { ...none, more: 'gas' as const }].map((k) => paint(k, size))).size).toBe(5)
    }
  })
})

describe('the room of the rounds', () => {
  const her = (p: { w: number; h: number }): Body => ({ x: p.w / 2, y: p.h / 2 + STAND.her, half: STAND.her, high: 2 * STAND.her })
  const boxAt = (size: number, x: number, y: number) => {
    const { w, h } = halfOf({ more: 'gas' }, size)
    return { x: x - w, y: y - 2 * h, w: 2 * w, h: 2 * h + size * STAND.word }
  }

  test('a large answer finds one where it hides no key, hint, thought, ring nor her, wherever its world is', () => {
    for (const p of PICTURES) {
      const hint = { x: p.w / 2 + 20, y: p.h / 2 - 24, half: 48, high: 60 }
      const thought = { x: p.w / 2 - 70, y: p.h / 2 - 20, half: 50, high: 56 }
      for (const r of [12, 90]) {
        const bodies = [...rimOf(p), her(p), hint, thought, ...ringed({ x: p.w * 0.7, y: p.h * 0.4, r })]
        for (let x = -20; x < p.w + 20; x += 29) {
          for (let y = -20; y < p.h + 20; y += 27) {
            const at = roomBy(p, boxAt(1, x, y), bodies)
            expect([p, r, x, y, at !== null && bodies.some((k) => meet(bodyOf(at), k)), at === null]).toEqual([p, r, x, y, false, false])
          }
        }
      }
    }
  })

  test('a small one goes only a little aside, or is not shown', () => {
    const p = PICTURES[0]
    const bodies = [...rimOf(p), her(p)]
    const own = boxAt(0, p.w / 2, p.h / 2 + 8)
    const at = roomBy(p, own, bodies, MOVES.small)
    expect(at !== null && Math.hypot(at.x - own.x, at.y - own.y) < MOVES.small && !bodies.some((k) => meet(bodyOf(at), k))).toBe(true)
    expect(roomBy(p, own, [{ x: p.w / 2, y: p.h, half: 200, high: p.h }], MOVES.small)).toBeNull()
  })

  test('what nobody looked at swells and pales slowly, and stands still for calm eyes', () => {
    const over = Array.from({ length: 40 }, (_, k) => breathOf(k / 10))
    expect([Math.max(...over) - Math.min(...over) > 0.3, Math.min(...over) > 0.4, breathOf(null)]).toEqual([true, true, 1])
  })
})

describe('her light', () => {
  test('keeps what it lies on in its reach: the view sinks to no moon beside her meanwhile', () => {
    const ship = { x: 0, y: 0, vx: 0, vy: 0, speed: 0, field: { world: { x: 20, y: 0, r: 9 }, near: 1, vx: 0, vy: 0 } } as unknown as Ship
    const zoomed = (still: boolean): number => {
      const c = new Camera()
      c.still = still
      for (let k = 0; k < 600; k++) {
        c.step(ship, 1 / 60, 720, 450)
      }
      return c.zoom
    }
    expect(zoomed(true)).toBeCloseTo(450 / HIGH, 2)
    expect(zoomed(false)).toBeGreaterThan(zoomed(true) * 2)
  })
})

describe('what a world may still come to', () => {
  const act = (more: Partial<ActRow>): ActRow => ({ sysId: 1, slot: 2, kind: 'seed', took: true, rung: 1, why: 'took', ...more }) as ActRow
  const of = (acts: ActRow[], more: Partial<Hoped> = {}) => hopeOf(acts, 1, 2, { mode: 1, rung: 0, peopled: false, year: 0, lasts: () => true, ...more })
  test('life if he brings it, a people once it grows, and what was refused is not hoped for again', () => {
    expect([of([]), of([act({})], { rung: 1 }), of([], { peopled: true })]).toEqual(['sow', 'wait', 'people'])
    expect([of([act({ took: false, rung: 0 })]), of([], { mode: 0 }), of([], { mode: 2 })]).toEqual([null, null, null])
  })

  test('what he sowed and a stone struck dead can be sown again', () => {
    expect([of([act({ rung: 0 })]), of([act({ rung: 0 })], { rung: 1 })]).toEqual(['sow', 'sow'])
  })

  test('life of its own never holds him, however green: only what he brought there does', () => {
    expect([of([], { rung: 1 }), of([act({ why: 'replaced' })], { rung: 1 }), of([], { rung: LAND_RUNG }), of([], { mode: 2, rung: LAND_RUNG })]).toEqual(['sow', 'wait', null, null])
  })

  test('nothing where the star does not leave it the time, and what grows needs only the years it still has before it', () => {
    const lasts = (most: number) => (years: number): boolean => years <= most
    expect([of([], { lasts: lasts(RIPENS - 1) }), of([], { lasts: lasts(RIPENS) })]).toEqual([null, 'sow'])
    const grown = act({ year: 100 })
    expect([of([grown], { rung: 1, year: 100, lasts: lasts(400) }), of([grown], { rung: 1, year: 100 + RIPENS - 400, lasts: lasts(400) })]).toEqual([null, 'wait'])
  })
})

describe('a mark at the edge of the picture', () => {
  const rimmed = (k: number, w: number, h: number): { x: number; y: number } => ({ x: w / 2 + Math.cos(k) * w, y: h / 2 + Math.sin(k) * w })
  test('is never under the keys, the picture of his wish or her gauges, wherever its world lies', () => {
    for (const [w, h] of [[720, 450], [640, 360], [960, 540]]) {
      for (let k = 0; k < Math.PI * 2; k += 0.02) {
        const to = rimmed(k, w, h)
        const r = 12
        const { x, y } = clearOf({ w, h }, to.x, to.y, r)
        const inside = (left: number, top: number, right: number, foot: number): boolean => x + r > left && x - r < right && y + r > top && y - r < foot
        expect([k, inside(0, 0, TAKEN.keys.wide, TAKEN.keys.high), inside(0, h - TAKEN.wish.high, TAKEN.wish.wide, h), inside(w / 2 - TAKEN.sill.half, h - TAKEN.sill.high, w / 2 + TAKEN.sill.half, h)]).toEqual([k, false, false, false])
        expect(x >= r && x <= w - r && y >= r && y <= h - r).toBe(true)
      }
    }
  })

  test('that room is no smaller than what stands there', () => {
    expect(TAKEN.wish.wide).toBeGreaterThanOrEqual(PLACE.x + STAGE.w - 10)
    expect(TAKEN.wish.high).toBeGreaterThanOrEqual(PLACE.y + STAGE.h / 2)
    expect(SIGN.high * 2).toBeGreaterThanOrEqual(STAGE.h)
    expect(TAKEN.sill.half).toBeGreaterThanOrEqual(Math.max(SILL.wide, CHART.x + CHART.half))
    expect(TAKEN.sill.high).toBeGreaterThanOrEqual(SILL.high)
  })
})

describe('the light held on a star of the map', () => {
  const light = (units: number): Light => ({ id: 5, du: 1, dv: 0, units, suns: 1, kind: 0, open: units < 5 }) as Light
  test('tells within a second what he knows of it, or that it is too far to see', () => {
    const read: number[] = []
    const notes = new Map<number, object>()
    const asks = new Answers({ chart: { of: (id: number) => notes.get(id) } as never, calm: true, year: () => 9, read: (id) => { read.push(id); notes.set(id, { id, year: 9, worlds: [], marks: noMarks(), sure: true }) } })
    const held = (on: Light, s: number): boolean[] => Array.from({ length: Math.round(s * 60) }, () => asks.step(1 / 60, on)).filter((k) => k)
    expect(READING.holdS).toBeLessThan(1)
    expect([held(light(REACH.units * READING.far + 1), 1).length, read, asks.over]).toEqual([1, [], null])
    const near = light(3)
    expect([held(near, 1).length, read, asks.over]).toEqual([0, [5], near])
    held(near, 1)
    expect(read).toEqual([5])
  })

  test('reaches every star she can leap to, the one beyond her ring too', () => {
    expect(readable({ ...light(REACH.units * READING.far * 2), open: true })).toBe(true)
  })

  test('its answer and the hint for the leap stand clear of each other and of the star, wherever that is', () => {
    const asks = new Answers({ chart: { of: () => ({ id: 5, year: 9, worlds: [], marks: noMarks(), sure: true }) } as never, calm: true, year: () => 9, read: () => undefined })
    const on = light(3)
    for (let k = 0; k < 60; k++) {
      asks.step(1 / 60, on)
    }
    for (const p of PICTURES) {
      for (let x = 20; x < p.w - 10; x += 34) {
        for (let y = 20; y < p.h - 20; y += 31) {
          const answer = asks.body({ ...p, at: () => ({ x, y }) })
          if (answer === null) {
            throw new Error('no answer')
          }
          const star = { x, y: y + 4, half: 4, high: 8 }
          const seen = { light: on, at: { x, y } }
          const [cue] = mapCues({ ...seen, unread: false }, {} as Standing, p, [answer])
          const held = mapHolds('KeyQ', seen, [answer])
          const [film, key] = [sheetAt(p, cue), bodyOf(boxOf(p, cue, { key: 'left' }, 'eye'))]
          expect([p, x, y, cue.act, held?.act, ...rimOf(p).map((k) => meet(answer, k))]).toEqual([p, x, y, 'leap', 'read', false, false, false])
          expect([p, x, y, meet(film, answer), meet(key, answer), meet(film, star), meet(answer, star)]).toEqual([p, x, y, false, false, false, false])
        }
      }
    }
  })
})
