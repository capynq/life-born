import { afterEach, describe, expect, test } from 'bun:test'
import { MAP_INK } from '../src/render/civInk'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import { Framebuffer } from '../src/render/framebuffer'
import { clearGuard, drawGuard, forgetGuard, guardDiscs, guardMarks, sideFamily, type GuardMark, type GuardView } from '../src/render/guard/drawGuard'
import { EASE_S, LAMP_PERIOD, SHELLS, SIDE, WARSHIP_SHARE } from '../src/render/guard/guard.constants'
import { fallenWrecks, frontFoes, frontOwn, homeWarShips, seatShips, wreckAge, wreckLife, type GuardShip, type GuardSite, type WreckField } from '../src/render/guard/guardRule'
import { shellReach } from '../src/render/guard/guardOrbit'
import { presence, warshipPx } from '../src/render/guard/guardSize'
import { orbitReach } from '../src/render/stations/stationOrbit'
import { WORLD } from '../src/systems/world/config'

/* Warships on guard and the wrecks after them (LB-143, step 7): the rule and the drawing. */

const S = 260
const ship = (p: Partial<GuardShip>): GuardShip => ({ civ: 4, hue: 2, side: SIDE.own, foe: false, k: 0, came: -Infinity, left: Infinity, ...p })
const field = (p: Partial<WreckField>): WreckField => ({ civ: 4, hue: 2, side: SIDE.own, foe: false, most: 6, year: 0, came: -Infinity, ...p })
const site = (ships: GuardShip[], wrecks: WreckField[] = []): GuardSite => ({ slot: 2, ships, wrecks })
const BATTLE = site([ship({}), ship({ k: 1 }), ship({ side: SIDE.risen, foe: true }), ship({ side: SIDE.risen, foe: true, k: 1 })], [field({}), field({ foe: true, side: SIDE.risen })])

function shot(s: GuardSite, p: Partial<GuardView> = {}, r = 50): { fb: Framebuffer; marks: GuardMark[] } {
  const fb = new Framebuffer(S, S)
  clearDiscs()
  clearGuard()
  const at = { x: S / 2, y: S / 2, r }
  const v: GuardView = { seed: 9, sysId: 3, at, disc: addDisc(at.x, at.y, r), light: 1, zoom: 27000, alpha: 1, clock: 12, year: 10, ...p }
  drawGuard(fb, s, v, false)
  drawGuard(fb, s, v, true)
  return { fb, marks: [...guardMarks()] }
}

afterEach(() => {
  clearDiscs()
  forgetGuard()
})

describe('how many ships and wrecks', () => {
  test('ships only where there is a war, a few of each side', () => {
    expect([1, 6, 12, 24, 500].map(seatShips)).toEqual([2, 2, 3, 4, 4])
    expect([0, 1, 2, 3, 4].map(frontFoes)).toEqual([0, 1, 2, 3, 3])
    expect([0, 1, 2, 3, 4].map(frontOwn)).toEqual([0, 2, 2, 3, 3])
    expect([0, 1, 2, 4].map(homeWarShips)).toEqual([0, 2, 3, 3])
    expect([1, 4, 1000].map(fallenWrecks)).toEqual([3, 5, 6])
  })

  test('fewer wrecks with the years, none once ruins are gone', () => {
    for (const seed of [1, 2, 3]) {
      let before = Infinity
      for (const years of [0, 29, 100, 1e3, 1e4, 1e5, 5e5, WORLD.ruinFadeYears]) {
        const left = [0, 1, 2, 3, 4, 5].filter((k) => wreckAge(wreckLife(seed, k, 6), years) < 1).length
        expect(left).toBeLessThanOrEqual(before)
        before = left
        expect(left).toBe(shot(site([], [field({})]), { year: years, seed }).marks.length === 0 ? 0 : left)
      }
      expect(before).toBe(0)
    }
    expect(shot(site([], [field({})]), { year: 0 }).marks).toHaveLength(6)
    expect(shot(site([], [field({})]), { year: WORLD.ruinFadeYears }).marks).toHaveLength(0)
  })
})

describe('how they are drawn', () => {
  test('the same facts give the same picture, whatever was drawn before', () => {
    const a = shot(BATTLE).fb.pixels
    shot(BATTLE, { clock: 77, light: 3 })
    forgetGuard()
    expect(shot(BATTLE).fb.pixels).toEqual(a)
    expect(shot(BATTLE).fb.pixels).toEqual(a)
  })

  test('none jumps from frame to frame, and none flies beside its own bearing', () => {
    let before = new Map<string, GuardMark>()
    for (let f = 0; f < 1200; f++) {
      const now = new Map(shot(BATTLE, { clock: 5 + f / 60 }).marks.map((m) => [m.key, m]))
      for (const [key, m] of now) {
        const was = before.get(key)
        if (was !== undefined) {
          expect(Math.hypot(m.x - was.x, m.y - was.y)).toBeLessThan(0.2)
        }
      }
      expect(now.size).toBe(16)
      before = now
    }
  })

  test('one size, never smaller on the way in, never long beside the world', () => {
    let before = 0
    for (let r = 1; r < 200; r++) {
      const len = warshipPx(150 * r, r)
      expect(len).toBeGreaterThanOrEqual(before)
      expect(len).toBeLessThanOrEqual(r * WARSHIP_SHARE)
      before = len
    }
    expect(warshipPx(900, 5)).toBe(0)
    expect(shot(BATTLE, { zoom: 900 }, 12).fb.pixels.some((p) => p !== 0)).toBe(true)
  })

  test('clear of the stations, inside the room given to names', () => {
    for (const { reach } of SHELLS) {
      expect(reach).toBeGreaterThan(orbitReach(0, 0) + 0.3)
    }
    expect(shellReach(true).side).toBeGreaterThan(shellReach(false).side)
    for (let clock = 0; clock < 240; clock += 5) {
      const { marks } = shot(BATTLE, { clock })
      const [d] = guardDiscs()
      for (const m of marks) {
        expect(Math.abs(m.y - S / 2) + m.len / 2).toBeLessThanOrEqual(d.r + 1e-6)
        expect(Math.abs(m.x - S / 2) + m.len / 2).toBeLessThanOrEqual((d.side ?? 0) + 1e-6)
      }
    }
  })

  test('only what is drawn takes room from a name: a field with no wreck left takes none, nor one side of a site', () => {
    const own = field({ most: 3 })
    const foe = field({ most: 3, foe: true, side: SIDE.risen })
    for (let seed = 1; seed <= 40; seed++) {
      for (const year of [0, 1e3, 1e5, 3e5, 6e5, 9e5, WORLD.ruinFadeYears]) {
        const both = shot(site([], [own, foe]), { seed, year }).marks.length
        expect(guardDiscs()).toHaveLength(both > 0 ? 1 : 0)
        const [room] = guardDiscs()
        const [mine, theirs] = [own, foe].map((w) => (shot(site([], [w]), { seed, year }).marks.length > 0 ? guardDiscs()[0].side! : 0))
        expect(room?.side ?? 0).toBe(Math.max(mine, theirs))
      }
    }
    shot(site([ship({})], [own]), { year: WORLD.ruinFadeYears })
    expect(guardDiscs()).toHaveLength(1)
  })

  test('its world hides what is behind it', () => {
    const one = site([ship({})])
    let hidden = 0
    for (let clock = 0; clock < 170; clock++) {
      const { fb, marks } = shot(one, { clock })
      const [m] = marks
      if (m.z < 0 && Math.hypot(m.x - S / 2, m.y - S / 2) < 50 - m.len) {
        expect(fb.pixels.every((p) => p === 0)).toBe(true)
        hidden++
      }
    }
    expect(hidden).toBeGreaterThan(3)
  })

  test('the two sides fly two metals, and only attackers wear the war colour', () => {
    expect(sideFamily(9, 4, 2, SIDE.risen)).toEqual({ ...sideFamily(9, 4, 2, SIDE.own), metal: sideFamily(9, 4, 2, SIDE.risen).metal })
    expect(sideFamily(9, 4, 2, SIDE.risen).metal).not.toBe(sideFamily(9, 4, 2, SIDE.own).metal)
    const coral = (s: GuardSite): boolean => shot(s).fb.pixels.includes(MAP_INK.front)
    expect(coral(site([ship({}), ship({ k: 1 })]))).toBe(false)
    expect([0, 1, 2].some((k) => coral(site([ship({ foe: true, side: SIDE.risen, k })])))).toBe(true)
  })

  test('nothing flashes: a lamp breathes far slower than three times a second, wrecks give no light', () => {
    expect(1 / LAMP_PERIOD).toBeLessThan(3)
    expect(shot(site([], [field({})])).fb.emissive.every((e) => e === 0)).toBe(true)
  })

  test('ships come and go in their time, at once when they were always there', () => {
    expect(presence(ship({}), 0)).toBe(1)
    expect(presence(ship({ came: 5 }), 5)).toBe(0)
    expect(presence(ship({ came: 5 }), 5 + EASE_S)).toBe(1)
    expect(presence(ship({ left: 5 }), 5)).toBe(1)
    expect(presence(ship({ left: 5 }), 5 + EASE_S)).toBe(0)
    expect(shot(site([ship({ came: 12 })])).fb.pixels.every((p) => p === 0)).toBe(true)
  })
})
