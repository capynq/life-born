import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { pairStarCard } from '../src/app/pairStarCard'
import { rareLookOf } from '../src/app/rare/rareLooks'
import { REVEAL_FRAMES } from '../src/render/closeStar.constants'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawPairGround, drawPairStars, firstOf, type PairPicture } from '../src/render/pairDraw'
import { newPairMotion, pairDrawnInto, pairShapeAt } from '../src/render/pairMotion'
import { newPairNow } from '../src/render/pairNow'
import { pairStarPlace } from '../src/render/pairPlace'
import { COMPANION_SALT } from '../src/render/pairs'
import { NO_MARKS, starMarks, type StarMarks } from '../src/render/rare/markBook'
import { JOIN_S, REST_TURN } from '../src/render/touching.constants'
import { sharedTempK, touchLookOf } from '../src/render/touchingLook'
import { touchingShare } from '../src/render/touchingPair'
import { levelOf } from '../src/render/touchingShape'
import { TouchCoats, type TouchLook } from '../src/render/touchingSkin'
import { Flag } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { emptyPlaces, pairAnomaly } from '../src/systems/pairOrbit'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { SavedList, type SavedRowData } from '../src/ui/savedList'
import { StarPortrait, type StarLook } from '../src/ui/starPortrait'
import type { TipLayer } from '../src/ui/tooltip'
import { touchKey } from '../src/ui/touchingPortrait'
import { SEED } from './helpers/pairCardScene'
import { type StubElement, withStubDom } from './helpers/stubDom'
import { apart, cardOf, H, inkOf, mapPicture, pair, run, SKINS_IN, touchingFrame, W, WALL } from './helpers/touchingScene'

/* The parts of a touching pair (LB-144 step B): what is left of the two stars, its skins, its turn, its card and its pictures. */

const TAU = 2 * Math.PI

function shot(picture: PairPicture, frames = 1): Framebuffer {
  const fb = new Framebuffer(W, H)
  for (let k = 0; k < frames; k++) {
    fb.clear(C.void)
    drawPairStars(fb, picture)
  }
  return fb
}

const lightOf = (fb: Framebuffer): number => fb.emissive.reduce((sum, v) => sum + v, 0)
const same = (a: Framebuffer, b: Framebuffer): boolean => a.pixels.every((ink, i) => ink === b.pixels[i]) && a.emissive.every((v, i) => v === b.emissive[i])

function wear(id: number, marks: Partial<StarMarks>): void {
  starMarks.aim(new Map([id, id ^ COMPANION_SALT].map((sun) => [sun, { ...NO_MARKS, ...marks }])))
  starMarks.step(0)
}

beforeEach(() => starMarks.clear())
afterEach(() => starMarks.clear())

describe('the two stars under the one body', () => {
  test('stay until its skins are made, then leave: nothing they wear shows, nor any light of their own', () => {
    const picture = mapPicture(pair(), { id: 2001 })
    const first = shot(picture)
    expect(same(shot(picture, 10), first)).toBe(true)
    const body = shot(picture, SKINS_IN)
    expect(same(body, first)).toBe(false)
    expect(same(shot({ ...picture, dress: { spotted: 2, gathered: 1, rays: 1 } }), body)).toBe(true)
    wear(2001, { soot: 1, dust: 1, bow: 1, bowX: 1, bowY: 0 })
    expect(same(shot(picture), body)).toBe(true)
    expect(lightOf(body)).toBeLessThan(1.6 * lightOf(first))
  })

  test('wear their soot while they are two, and less and less of it as they join', () => {
    const share = (joined: number): number => {
      const picture = mapPicture(pair(), { id: 2002, joined })
      const plain = shot(picture, SKINS_IN)
      wear(2002, { soot: 1 })
      const sooty = shot(picture)
      starMarks.clear()
      return sooty.pixels.reduce((n, ink, i) => n + (ink === plain.pixels[i] ? 0 : 1), 0)
    }
    const [none, some, all] = [share(0), share(0.2), share(1)]
    expect(none).toBeGreaterThan(20)
    expect(some).toBeGreaterThan(0)
    expect(some).toBeLessThan(none)
    expect(all).toBe(0)
  })

  test('draw their rays and flares in as they join, and none is left when the body stands', () => {
    const out = (joined: number, star: 0 | 1): number => {
      const picture = mapPicture(pair(), { id: 2004, joined, r: 8 })
      const discs = star === 0 ? { ...picture.discs, b: 0.4 } : { ...picture.discs, a: 0.4 }
      shot(picture, SKINS_IN)
      const at = (realTime: number, rays: number): Framebuffer => shot({ ...picture, discs, realTime, dress: { spotted: 0, gathered: 1, rays } })
      return Math.max(...Array.from({ length: 24 }, (_, k) => {
        const [long, none] = [at(k, 1), at(k, 0)]
        return long.pixels.reduce((n, ink, i) => n + (ink === none.pixels[i] ? 0 : 1), 0)
      }))
    }
    for (const star of [0, 1] as const) {
      expect(out(0, star)).toBeGreaterThan(5)
      expect(out(0.13, star)).toBe(out(0, star))
      expect(out(0.3, star)).toBe(0)
    }
  })

  test('are never part of one with a dead star, whatever the way they had come', () => {
    const { stars } = mapPicture(pair())
    const whole = { id: 2003, pair: pair(), giant: false }
    for (let k = 0; k < SKINS_IN; k++) {
      expect(touchingShare(whole, 1, [stars[0], { dwarf: true }])).toBe(0)
      touchingShare(whole, 1, stars)
    }
    expect(touchingShare(whole, 1, stars)).toBe(1)
    expect(touchingShare(whole, 0, stars)).toBe(0)
  })

  test('pass each other lower in front, and once they lean over upper in front', () => {
    const [low, high] = [{ ax: 0, ay: 5, bx: 0, by: 0 }, { ax: 0, ay: 0, bx: 0, by: 5 }]
    expect([firstOf(low, false, 0), firstOf(high, false, 0)]).toEqual([1, 0])
    expect([firstOf(low, false, 0.3), firstOf(high, false, 0.3)]).toEqual([0, 1])
    expect([firstOf(low, true, 0), firstOf(high, true, 0)]).toEqual([1, 1])
  })

  test('take their paths with them', () => {
    const ground = (joined: number): number => {
      const fb = new Framebuffer(W, H)
      drawPairGround(fb, { ...mapPicture(apart({ sep: 0.3 }), { joined, r: 4 }), ppw: 90 }, 1)
      return inkOf(fb)
    }
    expect(ground(0)).toBeGreaterThan(40)
    expect(ground(0.6)).toBeLessThan(ground(0))
    expect(ground(1)).toBe(0)
  })
})

describe('its skins', () => {
  const look = (kind: TouchLook['kind']): TouchLook => ({ kind, seeds: [11, 12], spots: 3 })

  test('come in once they are made, and a new kind comes in over the old', () => {
    const coats = new TouchCoats()
    const frames = (kind: TouchLook['kind'], done: () => boolean): number => {
      let n = 0
      for (; !done() && n < 500; n++) {
        coats.step(look(kind))
      }
      return n
    }
    frames('sun', () => coats.wears(look('sun')))
    expect(coats.shown).toBe(0)
    expect(frames('sun', () => coats.shown === 1)).toBe(REVEAL_FRAMES)
    coats.step(look('giant'))
    expect([coats.now?.kind, coats.next?.kind, coats.share, coats.shown]).toEqual(['sun', 'giant', 0, 1])
    frames('giant', () => coats.share > 0)
    const shares: number[] = []
    while (coats.next !== null) {
      shares.push(coats.share)
      coats.step(look('giant'))
    }
    expect(shares).toHaveLength(REVEAL_FRAMES - 1)
    expect(shares.every((v, k) => v > 0 && v < 1 && (k === 0 || v > shares[k - 1]))).toBe(true)
    expect([coats.now?.kind, coats.shown]).toEqual(['giant', 1])
  })

  test('are drawn over each other as they change', () => {
    const picture = mapPicture(pair(), { id: 2004 })
    const was = shot(picture, SKINS_IN)
    const swollen = { ...picture, discs: { ...picture.discs, giant: true } }
    const frames = Array.from({ length: 2 * SKINS_IN }, () => shot(swollen))
    const off = (a: Framebuffer, b: Framebuffer): number => a.pixels.reduce((n, ink, i) => n + (ink === b.pixels[i] ? 0 : 1), 0) / inkOf(was)
    expect(off(frames[0], was)).toBe(0)
    expect(off(frames.at(-1)!, was)).toBeGreaterThan(0.4)
    expect(Math.max(...frames.map((fb, k) => (k === 0 ? 0 : off(fb, frames[k - 1]))))).toBeLessThan(0.25)
  })
})

describe('its turn and its place', () => {
  test('one body leans over, two stars go round a circle', () => {
    const at = (joined: number) => {
      const p = pair()
      const m = { ...newPairMotion(p, 0, true), joined, mean: TAU / 4 - p.omega }
      const discs = { a: 20, b: 14 }
      const places = pairDrawnInto(emptyPlaces(), m, p, 90, discs)
      return { tall: Math.abs(places.by - places.ay), apart: pairShapeAt(m, 90, discs).a, uy: Math.abs(places.uy) }
    }
    const [two, one] = [at(0), at(1)]
    expect(two.tall).toBeCloseTo(two.apart, 6)
    expect(one.tall).toBeCloseTo(one.apart * levelOf(1), 6)
    expect(one.uy).toBeCloseTo(levelOf(1), 6)
    expect(levelOf(1)).toBeLessThan(0.5)
  })

  test('a follow of either star goes over to the middle of both', () => {
    const p = pair()
    const view = { count: 1, id: Int32Array.of(7), x: Float64Array.of(50), y: Float64Array.of(20), radius: Float64Array.of(1), mass: Float64Array.of(20), age: Float64Array.of(900), life: Float64Array.of(0.4), flags: Uint8Array.of(0) }
    const from = (joined: number, sun: 0 | 1): number => {
      const now = newPairNow(7, p, 0, true)
      now.motion.joined = joined
      const out = { x: 0, y: 0 }
      const pairs = { of: () => now, zoom: 90, span: H }
      expect(pairStarPlace(out, { ...view, pairs } as never, 0, 7, { sun, zoom: 90, seed: SEED, t: 0, spec: systemOfStar(SEED, 7) })).toBe(now)
      return Math.hypot(out.x - 50, out.y - 20)
    }
    for (const sun of [0, 1] as const) {
      expect(from(0, sun)).toBeGreaterThan(0.01)
      expect(from(0.7, sun)).toBeLessThan(0.7 * from(0, sun))
      expect(from(1, sun)).toBeCloseTo(0, 9)
    }
  })

  test('two that part keep the depth they had until they are two', () => {
    const m = newPairMotion(pair(0.2), 0, true)
    run(m, apart(), JOIN_S / 2, 1)
    expect(m.joined).toBeGreaterThan(0)
    expect(m.depth).toBeCloseTo(0.2, 6)
    run(m, pair(0.1), 8, 1)
    expect(m.depth).toBeCloseTo(0.1, 3)
  })

  test('on the map, where nothing turns, one body rests near side on and two stand where their birth put them', () => {
    for (const m0 of [0.2, 1.1, 2.9, 5]) {
      const m = newPairMotion(pair(0.139, { m0 }), 40)
      const off = m.mean + 0.7 - REST_TURN
      expect(Math.abs(off - Math.PI * Math.round(off / Math.PI))).toBeLessThan(1e-6)
      const two = newPairMotion(apart({ m0 }), 40)
      expect(Math.cos(two.mean - m0)).toBeCloseTo(1, 9)
      expect(Math.cos(pairAnomaly(apart({ m0 }), 0) - m0)).toBeCloseTo(1, 9)
    }
  })
})

describe('the card of either half', () => {
  const GIANT = { mA: 1.6 * GAME_MASS_PER_SUN, mB: 0.8 * GAME_MASS_PER_SUN }

  test('gives the one heat both share, that of the giant when one is swollen', () => {
    const heats = (frame: ReturnType<typeof touchingFrame>): string[] => ([0, 1] as const).map((sun) => pairStarCard(SEED, frame, 0, sun, 3, 'Kepler')!.heat)
    const [a, b] = heats(touchingFrame())
    expect(a).toBe(b)
    expect(a.replace(/\D/g, '')).toBe(String(Math.round(sharedTempK(pair()) / 100) * 100))
    expect(heats(touchingFrame({ ...GIANT, flags: Flag.Giant }))).toEqual(['Heat 3,500 K', 'Heat 3,500 K'])
  })

  test('wears the skin of both and nothing rare of its own', () => {
    const frame = touchingFrame()
    const cards = () => ([0, 1] as const).map((sun) => pairStarCard(SEED, frame, 0, sun, 3, 'Kepler')!)
    const plain = cards()
    wear(frame.id[0], { dust: 1, soot: 1, disc: 1 })
    expect(cards()).toEqual(plain)
    const { kind, spots } = touchLookOf(pair(), frame.id[0], false)
    for (const { look } of cards()) {
      expect(look.face?.marks).toBeUndefined()
      expect([look.face?.surface.kind, look.face?.surface.spots]).toEqual([kind, spots])
    }
  })
})

/* A clock on which every slice takes as long, however busy the machine; `tick` begins the next drawn frame. It never runs behind the real one or its own last use, as the frame's budget keeps the time it was last renewed. */
let slowNow = 0
function withSlowClock(play: (tick: () => void) => void): void {
  let now = Math.max(slowNow, performance.now()) + 1000
  const clock = spyOn(performance, 'now').mockImplementation(() => (now += 0.2))
  try {
    withStubDom(() => play(() => (now += 20)))
  } finally {
    clock.mockRestore()
    slowNow = now
  }
}

describe('its small pictures', () => {
  const lookOf = (id: number, depth?: number): StarLook => {
    const { look } = cardOf(pair(depth))
    return { ...look, pair: { ...look.pair!, touch: { ...look.pair!.touch!, id, look: { ...look.pair!.touch!.look, seeds: [id, id + 1] } } } }
  }

  test('are told apart by how deep the two sit', () => {
    const [a, b] = [0.1, 0.2].map((depth) => cardOf(pair()).look.pair!.touch && { ...cardOf(pair()).look.pair!.touch!, depth })
    expect(touchKey(a!, 0)).not.toBe(touchKey(b!, 0))
    expect(touchKey(a!, 0)).not.toBe(touchKey(a!, 1))
  })

  test('keep the sizes of the two among the rare things', () => {
    const frame = touchingFrame()
    const { star } = rareLookOf(SEED, frame, {} as never, 'touching', { id: frame.id[0], planet: null, sun: null, x: 0, y: 0 }, 0)!
    const card = cardOf(pair()).look
    expect([star?.radius, star?.pair?.look.radius]).toEqual([card.radius, card.pair?.look.radius])
  })

  test('are two stars side by side until the skin is made, a slice a frame, and then the one body', () => {
    withSlowClock((tick) => {
      const picture = new StarPortrait()
      const canvas = picture.canvas as unknown as StubElement
      const look = lookOf(3001)
      expect(picture.show(look)).toBe(false)
      const two = canvas.toDataURL()
      let asked = 1
      while (!picture.show(look) && asked < 500) {
        expect(canvas.toDataURL()).toBe(two)
        asked++
        tick()
      }
      expect(asked).toBeGreaterThan(2)
      expect(asked).toBeLessThan(500)
      const one = canvas.toDataURL()
      expect(one).not.toBe(two)
      /* Another picture of the same pair has the skin at once. */
      const again = new StarPortrait()
      expect(again.show(look)).toBe(true)
      expect((again.canvas as unknown as StubElement).toDataURL()).toBe(one)
      /* As it swells it keeps the skin it had until the new one is made. */
      const swollen = { ...look, pair: { ...look.pair!, touch: { ...look.pair!.touch!, look: { ...look.pair!.touch!.look, kind: 'giant' as const } } } }
      expect(picture.show(swollen)).toBe(false)
      expect(canvas.toDataURL()).toBe(one)
    })
  })

  test('are made one after another in the saved list, by its ticks', () => {
    withSlowClock((tick) => {
      const list = new SavedList({ show: () => {}, hide: () => {}, owns: () => false } as unknown as TipLayer)
      const rows = [3101, 3102].map((id): SavedRowData => ({ key: `s${id}`, name: `Star ${id}`, state: '', art: { kind: 'star', look: lookOf(id) }, open: () => {} }))
      list.render(rows)
      const shots = (): string[] => (list.node as unknown as StubElement).find((node) => node.tag === 'canvas').filter((node) => !node.hidden).map((node) => node.toDataURL())
      const first = shots()
      expect(first).toHaveLength(2)
      list.render(rows)
      expect(shots()).toEqual(first)
      for (let k = 0; k < 200; k++) {
        tick()
        list.make()
      }
      const made = shots()
      expect(made.map((url, k) => url !== first[k])).toEqual([true, true])
      list.make()
      expect(shots()).toEqual(made)
    })
  })
})

test('a pair that joins before the eye never flashes: its skins stand before the body comes in', () => {
  const picture = mapPicture(apart(), { id: 2005 })
  const p = pair()
  let last = shot(picture)
  let most = 0
  for (let s = 0; s < JOIN_S * 1.2; s += WALL) {
    run(picture.motion, p, WALL / 2, 1)
    const next = shot({ ...picture, pair: p, places: pairDrawnInto(emptyPlaces(), picture.motion, p, picture.ppw, picture.discs) })
    most = Math.max(most, Math.abs(lightOf(next) - lightOf(last)) / lightOf(last))
    last = next
  }
  expect(picture.motion.joined).toBe(1)
  expect(most).toBeLessThan(0.05)
})
