import { afterEach, describe, expect, test } from 'bun:test'
import { launchesOf, YardScene } from '../src/app/yardScene'
import { CIV_SHIP_COLUMNS, SHIP_KIND } from '../src/features/civs/frame'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import type { Berth } from '../src/render/craftDraw'
import { layLane, newLay } from '../src/render/craftWay'
import { Framebuffer } from '../src/render/framebuffer'
import { EASE_S } from '../src/render/guard/guard.constants'
import { familyOf } from '../src/render/ships/family'
import { drawShip } from '../src/render/ships/shipSprite'
import { cutsBegin, laid, Shelf } from '../src/render/ships/polyPicture'
import { shipPx } from '../src/render/ships/shipSize'
import { PURPOSE } from '../src/render/ships/ships.constants'
import type { SystemCraft } from '../src/render/trafficTypes'
import { berthOf, bigBerth, clearYards, drawYard, forgetYards, sharesOf, startOf, yardDiscs, yardMarks, type YardView } from '../src/render/yards/drawYard'
import { hullPicture, stepsAt } from '../src/render/yards/hullPicture'
import { bowSide, leaveSlip } from '../src/render/yards/leaveSlip'
import { layoutOf } from '../src/render/yards/yardPlan'
import { builtOf, SlipBook, slipOfRung, slipStands, yardsOf, type Slip, type Stay, type YardSite } from '../src/render/yards/yardRule'
import { BLOCKS, FRAMES_AHEAD, SLIP_YEARS, STANDS } from '../src/render/yards/yards.constants'

/* Yards where builders and colony ships are put together (LB-143, step 9): the rule, the scene and the drawing. */

const S = 240
const HERE: Stay = { came: -Infinity, left: Infinity }
const site = (p: Partial<YardSite> = {}): YardSite => ({ slot: 2, civ: 4, hue: 2, swarm: HERE, big: null, ...p })
const slip = (p: Partial<Slip> = {}): Slip => ({ share: 1, built: 0.5, purpose: PURPOSE.builder, len: shipPx(PURPOSE.builder, 27000), ...p })
const swarm = (p: Partial<SystemCraft> = {}): SystemCraft => ({ sysId: 3, civ: 4, hue: 2, seat: 2, hops: 2, busy: 2, habitats: 0, ring: 0, builders: 2, builderCiv: 4, builderHue: 2, builderSeat: 2, swarm: 0.2, ...p })

function shot(s: YardSite, p: Partial<YardView> = {}, r = 60): { fb: Framebuffer; written: number } {
  const zoom = p.zoom ?? 27000
  const fb = new Framebuffer(S, S)
  clearDiscs()
  clearYards()
  const world = { x: 20, y: S / 2, r }
  addDisc(world.x, world.y, r)
  const lay = newLay()
  layLane(lay, world, { x: 9000, y: S / 2, r: 0 }, 0, 1.32)
  return { written: drawYard(fb, s, { seed: 9, sysId: 3, world, ...berthOf(lay, zoom), light: 0, zoom, alpha: 1, clock: 12, slips: [slip(), slip({ built: 0.2 }), slip({ built: 1 })], ...p }), fb }
}

afterEach(() => {
  clearDiscs()
  forgetYards()
})

describe('where a yard stands', () => {
  test('only where builders leave, or where a colony ship left not long ago', () => {
    const launch = { civ: 4, hue: 2, slot: 2, year: 1e9 }
    expect(yardsOf(undefined, undefined, 1e9)).toEqual([])
    expect(yardsOf(swarm({ builders: 0 }), undefined, 1e9)).toEqual([])
    expect(yardsOf(swarm(), undefined, 1e9)).toEqual([{ slot: 2, civ: 4, hue: 2, swarm: true, big: false }])
    expect(yardsOf(swarm(), launch, 1e9)).toEqual([{ slot: 2, civ: 4, hue: 2, swarm: true, big: true }])
    expect(yardsOf(swarm(), { ...launch, civ: 7, slot: 1 }, 1e9).map((y) => [y.civ, y.swarm, y.big])).toEqual([[4, true, false], [7, false, true]])
    expect([launch.year - 1, launch.year, launch.year + SLIP_YEARS - 1, launch.year + SLIP_YEARS].map((y) => slipStands(launch, y))).toEqual([false, true, true, false])
    expect(slipStands({ ...launch, slot: -1 }, 1e9)).toBe(false)
  })

  test('the last colony ship of a system counts, from its people’s seat or its colony there', () => {
    const row = (civ: number, from: number, year: number, kind: number): number[] => [civ, from, 99, year, year + 1000, kind]
    const ships = Float64Array.from([...row(4, 30, 100, SHIP_KIND.colony), ...row(5, 30, 200, SHIP_KIND.voyager), ...row(4, 30, 300, SHIP_KIND.colony), ...row(4, 31, 50, SHIP_KIND.colony), ...row(6, 32, 60, SHIP_KIND.colony)])
    expect(ships.length % CIV_SHIP_COLUMNS).toBe(0)
    const book = { ...tables(), ships }
    const out = launchesOf(book, { hueOf: () => 3 })
    expect([...out].map(([sys, l]) => [sys, l.civ, l.slot, l.year])).toEqual([[30, 4, 2, 300], [31, 4, 5, 50], [32, 6, -1, 60]])
  })
})

const tables = (): Parameters<typeof launchesOf>[0] =>
  ({ civs: new Map([[4, { id: 4, seatHost: 77, seatSlot: 2 }]]), sysOfHost: (h: number) => (h === 77 ? 30 : -1), count: 1, sys: [31], civ: [4], colony: [5], rev: 1, worldYear: 1e9, ships: new Float64Array(0) }) as unknown as Parameters<typeof launchesOf>[0]

describe('the scene', () => {
  test('the slip a launch puts there has come in while its ship is still on it, stays, and goes as it came', () => {
    const scene = new YardScene()
    const hues = { hueOf: () => 3, changes: 0 }
    const flying = { craft: new Map<number, SystemCraft>(), rev: 1 }
    const book = tables()
    scene.sync(book, flying, hues, 10, false)
    const ships = Float64Array.from([4, 30, 99, 1e9, 1e9 + 1000, SHIP_KIND.colony])
    const launched = { ...book, ships, rev: 2 }
    const share = (clock: number, from: typeof book): number => {
      scene.sync(from, flying, hues, clock, false)
      const site = scene.sites.get(30)?.[0]
      return site === undefined ? 0 : sharesOf(site, [], clock).share
    }
    expect([share(20, launched), share(20.36, launched), share(21.2, launched), share(90, launched)]).toEqual([0, 1, 1, 1])
    const late = { ...launched, worldYear: 1e9 + SLIP_YEARS, rev: 3 }
    expect(share(100, late)).toBe(1)
    expect(share(100 + EASE_S / 2, late)).toBeCloseTo(0.5)
    const again = share(100 + EASE_S / 2, { ...launched, rev: 4 })
    expect(again).toBeGreaterThan(0.4)
    expect(share(100 + EASE_S, { ...launched, rev: 4 })).toBe(1)
  })

  test('a yard is there at once after a load, and comes and goes in EASE_S later', () => {
    const scene = new YardScene()
    const hues = { hueOf: () => 3, changes: 0 }
    const flying = { craft: new Map([[1, swarm()]]), rev: 1 }
    scene.sync(tables(), flying, hues, 10, false)
    expect(scene.sites.get(3)?.map((s) => s.swarm)).toEqual([HERE])
    const none = { craft: new Map<number, SystemCraft>(), rev: 2 }
    scene.sync(tables(), none, hues, 20, false)
    expect(scene.sites.get(3)?.[0].swarm).toEqual({ came: -Infinity, left: 20 })
    scene.sync(tables(), none, hues, 20 + EASE_S / 2, false)
    expect(scene.sites.size).toBe(1)
    scene.sync(tables(), none, hues, 20 + EASE_S, false)
    expect(scene.sites.size).toBe(0)
    scene.sync(tables(), { ...flying, rev: 3 }, hues, 40, false)
    expect(scene.sites.get(3)?.[0].swarm).toEqual({ came: 40, left: Infinity })
    scene.sync(tables(), { ...none, rev: 4 }, hues, 50, true)
    expect(scene.sites.size).toBe(0)
  })
})

describe('what stands in it', () => {
  test('a hull is begun after its slip falls empty and done before it leaves, and only grows', () => {
    let before = 0
    for (let since = 0; since <= 1; since += 0.01) {
      const built = builtOf(since, 1 - since)
      expect(built).toBeGreaterThanOrEqual(before)
      before = built
    }
    expect([builtOf(0, 1), builtOf(0.95, 0.05), before]).toEqual([0, 1, 1])
  })

  test('each slip shows the next of its own craft to leave', () => {
    const book = new SlipBook()
    book.begin()
    book.see(0, 1, 0.8, 0.2, PURPOSE.freighter, 20)
    book.see(0, 1, 0.3, 0.7, PURPOSE.builder, 22)
    book.see(slipOfRung(1), 0.4, 0.5, 0.5, PURPOSE.builder, 21)
    const [first, second, third] = book.all()
    expect([first.purpose, first.len, second.share, third.share]).toEqual([PURPOSE.freighter, 20, 0.4, 0])
    expect(first.built).toBeCloseTo(builtOf(0.3, 0.2))
    expect([0, 1, 2, 3, 8].map(slipOfRung)).toEqual([0, 1, 2, 2, 2])
  })

  test('a real trip’s builder is put together in the years before its own departure', () => {
    const at = (year: number): number => {
      const book = new SlipBook()
      book.begin()
      book.seeTrip({ id: 3, depart: 100, arrive: 102 }, year, PURPOSE.builder, 20)
      return book.all()[0].built
    }
    expect([98, 99, 99.02].map(at)).toEqual([0, 0, 0])
    expect(at(99.5)).toBeGreaterThan(0.4)
    expect([at(99.95), at(100)]).toEqual([1, 0])
  })

  test('a done hull is the very ship that flies, and it grows block by block', () => {
    const f = familyOf(9, 4, 2)
    const len = 23
    const whole = hullPicture(f, PURPOSE.builder, len, 0, 1, 1)
    const fb = new Framebuffer(80, 80)
    drawShip(fb, f, PURPOSE.builder, { x: 40, y: 40, heading: 0, len, burn: 0, light: 1, over: false }, () => false)
    for (let k = 0; k < whole.ink.length; k++) {
      expect(fb.pixels[(40 + whole.y[k]) * 80 + 40 + whole.x[k]]).toBe(whole.ink[k])
    }
    let before = 0
    for (let k = 0; k <= BLOCKS + FRAMES_AHEAD; k++) {
      const n = hullPicture(f, PURPOSE.builder, len, 0, 1, (k + 0.01) / (BLOCKS + FRAMES_AHEAD)).ink.length
      expect(n).toBeGreaterThanOrEqual(before)
      before = n
    }
    expect(stepsAt(len, 1)).toBe(BLOCKS + FRAMES_AHEAD)
    expect(before).toBe(whole.ink.length)
  })
})

describe('how it is drawn', () => {
  test('the same facts give the same picture, whatever was drawn before', () => {
    const a = shot(site({ big: HERE })).fb.pixels
    shot(site(), { clock: 99, light: 2 })
    forgetYards()
    expect(shot(site({ big: HERE })).fb.pixels).toEqual(a)
  })

  test('its hulls stand in their slips and all of it lies inside the room it takes', () => {
    for (const s of [site(), site({ big: HERE }), site({ swarm: null, big: HERE })]) {
      const { fb } = shot(s)
      const [room] = yardDiscs()
      for (let k = 0; k < fb.pixels.length; k++) {
        if (fb.pixels[k] !== 0) {
          expect(Math.hypot((k % S) - room.x, Math.floor(k / S) - room.y)).toBeLessThan(room.r + 1)
        }
      }
      expect(yardMarks().filter((m) => m.kind === 'hull')).toHaveLength(s.swarm === null ? 0 : 3)
    }
  })

  test('it never shrinks on the way in and is not drawn over a far world', () => {
    let before = 0
    for (let zoom = 300, r = 4; zoom <= 27000; zoom *= 1.3, r *= 1.2) {
      shot(site(), { zoom }, r)
      const len = yardMarks().find((m) => m.kind === 'yard')?.len ?? 0
      expect(len).toBeGreaterThanOrEqual(before)
      before = len
    }
    expect(before).toBeGreaterThan(20)
    expect(shot(site(), { zoom: 300 }, 4).written).toBe(0)
  })

  test('nothing moves while the clock stands, and a tug never jumps', () => {
    let before = [...marksOf(0)]
    for (let f = 1; f < 1500; f++) {
      const now = marksOf(f / 60)
      now.forEach((m, k) => {
        expect(Math.hypot(m.x - before[k].x, m.y - before[k].y)).toBeLessThan(0.2)
      })
      before = now
    }
    expect(marksOf(25)).toEqual(marksOf(25))
  })
})

function marksOf(clock: number): { x: number; y: number }[] {
  shot(site(), { clock })
  return yardMarks().filter((m) => m.kind === 'tug').map(({ x, y }) => ({ x, y }))
}

describe('how a ship leaves', () => {
  test('when the star moves on a step one picture is cut a draw, and one made from another is made whole', () => {
    const shelf = new Shelf(9)
    const made: string[] = []
    const get = (thing: string, step: string, inner = (): unknown => null): void => void shelf.get(thing, step, () => (inner(), made.push(thing + step), laid([])))
    cutsBegin()
    get('a', '1')
    get('b', '1')
    expect(made).toEqual(['a1', 'b1'])
    for (const want of [['a2'], ['b2'], []]) {
      made.length = 0
      cutsBegin()
      get('a', '2')
      get('b', '2')
      expect(made).toEqual(want)
    }
    made.length = 0
    get('cold', '1', () => get('a', '3'))
    expect(made).toEqual(['a3', 'cold1'])
  })

  test('a builder leaves its own slip, as big as its hull there; one that comes home, or has no yard, ends as a speck', () => {
    const lay = newLay()
    layLane(lay, { x: 20, y: 120, r: 60 }, { x: 9000, y: 120, r: 0 }, 0, 1.32)
    const len = shipPx(PURPOSE.builder, 27000)
    const view = { seed: 9, sysId: 3, world: lay.a, ...berthOf(lay, 27000), light: 0, zoom: 27000, alpha: 1, clock: 0, slips: [slip(), slip({ share: 0.5 }), slip()] }
    const from = (yard: boolean, k: number, back = false): Berth => startOf(yard ? { site: site(), view } : undefined, lay, k, 27000, back, { x: 0, y: 0, over: 1, share: 0, slip: 1 })
    const at = layoutOf(sharesOf(site(), view.slips, 0), 2)
    for (const k of [0, 1, 2]) {
      expect(from(true, k).y - from(false, 0).y).toBeCloseTo(at.slips[k] * len)
      expect(from(true, k)).toMatchObject({ share: 1, slip: view.slips[k].share, over: STANDS * len })
    }
    expect([from(false, 0).share, from(true, 0, true).share]).toEqual([0, 0])
  })

  test('a colony ship goes from its berth onto its leg without a jump or a kink', () => {
    const v = { x: 100, y: 50, heading: 0.4, slips: [slip(), slip(), slip()], zoom: 27000, world: { x: 0, y: 0, r: 60 }, clock: 0 }
    const berth = { ...bigBerth(site({ big: HERE }), v), bow: 1 }
    const leg = { x: 0, y: 0, ux: Math.cos(1.5), uy: Math.sin(1.5), len: 900 }
    const at = { x: 0, y: 0, a: 0 }
    leaveSlip(berth, leg, 0, at)
    expect([at.x, at.y, at.a]).toEqual([berth.x, berth.y, berth.heading].map((n) => expect.closeTo(n, 6)))
    let was = { ...at }
    for (let k = 1; k <= 500; k++) {
      leaveSlip(berth, leg, k / 500, at)
      expect(Math.hypot(at.x - was.x, at.y - was.y)).toBeLessThan(5)
      expect(Math.abs(at.a - was.a)).toBeLessThan(0.06)
      was = { ...at }
    }
    expect([at.x, at.y]).toEqual([leg.ux * 900, leg.uy * 900].map((n) => expect.closeTo(n, 6)))
  })

  test('one whose leg lies right against its slip turns round in a bow, not where it stands', () => {
    for (const heading of [3.1, -3.1, 2.6]) {
      const leg = { x: 0, y: 0, ux: Math.cos(heading), uy: Math.sin(heading), len: 2000 }
      const at = { x: 0, y: 0, a: 0 }
      let was = 0
      for (let k = 0; k <= 72; k++) {
        leaveSlip({ x: 60, y: 0, heading: 0, bow: bowSide(0, leg) }, leg, (k / 72) ** 2, at)
        expect(Math.abs(Math.atan2(Math.sin(at.a - was), Math.cos(at.a - was)))).toBeLessThan(0.45)
        was = at.a
      }
      expect([at.x, at.y]).toEqual([leg.ux * 2000, leg.uy * 2000].map((n) => expect.closeTo(n, 6)))
    }
  })
})
