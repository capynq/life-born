import { beforeEach, describe, expect, test } from 'bun:test'
import { DUST_SEEN, LONE_TURN_S } from '../src/render/birthDisc/disc.constants'
import { discOf, fillDiscs } from '../src/render/birthDisc/discBook'
import { discPlaceOf, discReachPx, discRoom, discSeenPx } from '../src/render/birthDisc/discPlace'
import { fillLoneDiscs, loneDiscOf } from '../src/render/birthDisc/loneBook'
import { loneSeenPx } from '../src/render/birthDisc/loneDraw'
import { turnedAt } from '../src/render/birthDisc/turning'
import { Camera } from '../src/render/camera'
import { MemberYield } from '../src/render/memberYield'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawBodies } from '../src/render/sceneBodies'
import { MapHoles } from '../src/render/sceneHoles'
import { Kind } from '../src/sim/bodies'
import { drawnOffsetInto } from '../src/systems'
import { discReachAU, hostOfCeiling } from '../src/systems/birthDisc'
import { bornFor, giant, heldTo, id, NOW, ROGUE, SEED, star, SUN, system, torn, viewOf } from './helpers/tornRows'

function forget(): void {
  fillDiscs(viewOf([]), NOW, SEED)
  fillLoneDiscs(viewOf([]), NOW, SEED)
}

beforeEach(forget)

describe('a great disc as its giant is torn away', () => {
  test.each([
    ['round a sun', SUN, 0],
    ['round a light star', 4, 0],
    ['round a star of thin gas', SUN, giant.massEarth * 0.6],
  ])('keeps its width, its gaps and its age: %s', (_, mass, ceiling) => {
    const bornAt = bornFor(0.3, mass, ceiling)
    fillDiscs(viewOf([star({ mass, ceiling, bornAt })]), NOW, SEED)
    const before = discOf(giant)!
    fillLoneDiscs(viewOf([star({ mass, ceiling, bornAt }), torn({ bornAt, ceiling })]), NOW, SEED)
    const after = loneDiscOf(ROGUE)!
    expect(before.reach).toBeCloseTo(discReachAU(heldTo(ceiling), mass), 9)
    expect(after.part).toBeCloseTo(before.part, 9)
    expect(after.ratio).toBe(before.ratio)
    expect(after.great).toBe(before.great)
    expect(after.giant?.disc.reach).toBe(before.reach)
    expect(after.giant?.disc.room).toBeCloseTo(before.room, 9)
    expect(after.way).toMatchObject({ flat: before.flat, lean: before.lean, seed: before.seed })
  })

  test('is as wide on the map as it was in its system', () => {
    const bornAt = bornFor(0.3)
    const zoom = 80
    fillDiscs(viewOf([star({ bornAt })]), NOW, SEED)
    fillLoneDiscs(viewOf([star({ bornAt }), torn({ bornAt })]), NOW, SEED)
    const place = discPlaceOf(system, giant, zoom)!
    expect(loneSeenPx(ROGUE, place.shape.r, zoom)).toBeCloseTo(discSeenPx(place), 6)
  })

  test('with its star gone the mass is told by the ceiling, which the star set', () => {
    expect(hostOfCeiling(0)).toBeGreaterThan(0)
    const ceiling = giant.massEarth * 0.8
    const mass = hostOfCeiling(ceiling)
    const bornAt = bornFor(0.4, mass, ceiling)
    const parts = [[star({ mass, ceiling, bornAt }), torn({ bornAt, ceiling })], [torn({ bornAt, ceiling })]].map((rows) => {
      forget()
      fillLoneDiscs(viewOf(rows), NOW, SEED)
      return loneDiscOf(ROGUE)!
    })
    expect(parts[1].part).toBeCloseTo(parts[0].part, 9)
    expect(parts[1].ratio).toBeCloseTo(parts[0].ratio, 9)
  })

  /* A dead star is no host, or a white dwarf with a small part of its mass, and a ceiling is seldom set. */
  test.each([
    ['a neutron star', Kind.NeutronStar, -1],
    ['a white dwarf', Kind.WhiteDwarf, id],
  ])('of a heavy star that left %s: as the mass at the end says, not as a sun would have it', (_, kind, sysId) => {
    const HEAVY = 40
    const left = { id: 99, kind, mass: 1.4, sysId }
    const seen = (part: number, origin: number): number | null => {
      forget()
      const bornAt = bornFor(part, HEAVY)
      fillLoneDiscs(viewOf([star({ ...left, bornAt }), torn({ bornAt, origin })]), NOW, SEED)
      return loneDiscOf(ROGUE)?.part ?? null
    }
    expect(seen(0.6, HEAVY)).toBeCloseTo(0.6, 9)
    expect(loneDiscOf(ROGUE)!.giant?.disc.reach).toBeCloseTo(discReachAU(giant, HEAVY), 9)
    expect(seen(1.05, HEAVY)).toBeNull()
    expect(seen(0.6, 0)).not.toBeCloseTo(0.6, 3)
  })

  test('with its star gone it is still lit from where that star stood, and a reload shows the same', () => {
    const bornAt = bornFor(0.3)
    const lit = (age: number): { x: number; y: number } => {
      fillLoneDiscs(viewOf([torn({ bornAt, age, x: 3 })]), NOW + age, SEED)
      return { ...loneDiscOf(ROGUE)!.light }
    }
    const { dx, dy } = drawnOffsetInto({ dx: 0, dy: 0 }, giant.x, giant.e, giant.omega, giant.m0, giant.period, NOW)
    const first = lit(0)
    expect(first.x).toBeCloseTo(-dx / Math.hypot(dx, dy), 9)
    expect(first.y).toBeCloseTo(-dy / Math.hypot(dx, dy), 9)
    expect(lit(5)).toEqual(first)
    forget()
    expect(lit(5).x).toBeCloseTo(first.x, 9)
  })

  test('goes from the light of its star to its own by its age alone, so a reload shows the same', () => {
    const bornAt = bornFor(0.3)
    const at = (age: number): number => {
      fillLoneDiscs(viewOf([star({ bornAt, x: -3 }), torn({ bornAt, age, x: 1 })]), NOW, SEED)
      return loneDiscOf(ROGUE)!.turned
    }
    const [from, to] = LONE_TURN_S
    expect(at(0)).toBe(0)
    expect(loneDiscOf(ROGUE)!.light).toEqual({ x: -1, y: 0 })
    let last = 0
    for (let age = from; age <= to; age += 0.5) {
      const now = at(age)
      expect(now).toBeGreaterThanOrEqual(last)
      expect(now - last).toBeLessThan(0.12)
      last = now
    }
    expect(at(to)).toBe(1)
    const middle = at((from + to) / 2)
    forget()
    expect(at((from + to) / 2)).toBe(middle)
  })

  test('its bright rings keep the light of the star longest', () => {
    const turns = [C.abyss, C.maroon, C.ochre, C.starPale].map((ink) => turnedAt(ink, 0, 0))
    expect(turns).toEqual([...turns].sort((a, b) => a - b))
    for (let k = 0; k < 16; k++) {
      expect(turnedAt(C.abyss, k & 3, k >> 2)).toBeLessThan(0.5)
      expect(turnedAt(C.white, k & 3, k >> 2)).toBeLessThan(1)
    }
  })
})

describe('the last dust of a great disc', () => {
  const at = (part: number): void => {
    const bornAt = bornFor(part)
    forget()
    fillDiscs(viewOf([star({ bornAt })]), NOW, SEED)
    fillLoneDiscs(viewOf([star({ bornAt }), torn({ bornAt, age: 1e4 })]), NOW, SEED)
  }

  test('lets its name and its marks draw in to the giant, in a system and alone', () => {
    const zoom = 80
    at(0.3)
    const place = discPlaceOf(system, giant, zoom)!
    expect(discSeenPx(place)).toBe(discReachPx(place))
    const { r } = place.shape
    let [seen, lone] = [Infinity, Infinity]
    for (let part = 0.6; part < 1; part += 0.003) {
      at(part)
      const now = discPlaceOf(system, giant, zoom)
      expect(discSeenPx(now)).toBeLessThanOrEqual(seen + 1e-9)
      expect(loneSeenPx(ROGUE, 5, zoom)).toBeLessThanOrEqual(lone + 1e-9)
      seen = discSeenPx(now)
      lone = loneSeenPx(ROGUE, 5, zoom)
      if ((loneDiscOf(ROGUE)?.stage.density ?? 0) <= DUST_SEEN[0]) {
        expect(lone).toBe(5)
        expect(discRoom(now, r)).toEqual({ r })
      }
    }
    expect(lone).toBe(5)
  })
})

describe('a lost giant on the far map', () => {
  test('is drawn while it is the chosen one, though the other small bodies are not', () => {
    const camera = new Camera()
    camera.setView(200, 200)
    camera.place(0, 0, 0.04)
    const bornAt = bornFor(0.3)
    const view = viewOf([star({ bornAt, x: 1e5 }), torn({ bornAt })])
    fillLoneDiscs(view, NOW, SEED)
    const inked = (focusStarId: number | undefined): number => {
      const fb = new Framebuffer(200, 200)
      const swarms = { of: () => 0, drew: () => false } as never
      drawBodies(fb, view, camera, { epoch: 'cosmos', time: NOW, realTime: 0, focusStarId } as never, 1, 0, 0, SEED, () => 0, new MapHoles(), new MemberYield(), swarms, new Set())
      return fb.pixels.filter((ink) => ink !== fb.pixels[0]).length
    }
    expect(inked(undefined)).toBe(0)
    expect(inked(ROGUE)).toBeGreaterThan(20)
  })
})
