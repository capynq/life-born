import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Screen } from '../src/story/base/screen'
import { Charge } from '../src/story/jump/charge'
import { BREATH_S, CHARGE, LEAP, NEARER } from '../src/story/jump/jump.constants'
import { Leap } from '../src/story/jump/leap'
import { newBent } from '../src/story/jump/look/bent'
import { Lens } from '../src/story/jump/look/lens'
import { Nearer } from '../src/story/jump/nearer'
import { fuelAfter } from '../src/story/jump/price'
import type { StoryState } from '../src/story/keep/storyState'
import { goneAt, paceAt } from '../src/story/jump/way/track'
import { POINTED } from '../src/story/map/map.constants'
import { MapScene } from '../src/story/map/mapScene'
import type { Light } from '../src/story/map/stars/reach'
import { Arrival } from '../src/story/start/arrival'
import { keptAt, standInPage, storyRig, type Rig } from './helpers/storyRig'
import { LOOKS } from '../src/story/rounds/rounds.constants'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

/* What a leap keeps to itself. */
interface Kept {
  ports: { over(): boolean }
  gone: number
  more: number
  passing: { all: { star: unknown }[]; place(b: { star: unknown }, gone: number, more: number): number }
}

const mapOf = (r: Rig): MapScene => r.loop.now as MapScene

/* On the map, pointing at the first star in reach. */
function aimed(calm = false): { r: Rig; to: Light } {
  const r = storyRig(calm)
  ;(r.journey as unknown as { resume(state: StoryState, away: number): boolean }).resume(keptAt(r), 0)
  r.until(() => r.journey.stay !== null && r.loop.now === r.journey.stay.landings)
  r.needs.fuel = 0.9
  r.press('KeyM')
  expect(r.until(() => r.loop.now instanceof MapScene && r.loop.now.open, 300)).toBe(true)
  const to = mapOf(r).lights.find((l) => l.open) as Light
  r.input.seen = true
  for (let k = 0; k < 60; k++) {
    Object.assign(r.input, { mx: mapOf(r).at(to).x, my: mapOf(r).at(to).y })
    r.tick()
  }
  return { r, to }
}

/* How many cells are clearly other than they were, between so near and so far from her. */
function changed(r: Rig, was: Uint32Array, from: number, to: number): number {
  const { w, h, px32 } = r.screen
  const { x, y } = r.journey.stay?.scene.pose ?? { x: 0, y: 0 }
  let n = 0
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const d = Math.hypot(i - x, j - y)
      const k = j * w + i
      n += d >= from && d < to && Math.abs((px32[k] & 255) - (was[k] & 255)) > 40 ? 1 : 0
    }
  }
  return n
}

const NEAR = 24
const FAR = 100

describe('the light she draws to her', () => {
  const light: Light = { id: 1, du: 0.1, dv: 0, units: 50, suns: 1, kind: Kind.Star, open: true }
  const held = (calm: boolean): { charge: Charge; after: number[] } => {
    const charge = new Charge(calm)
    for (let t = 0; t < CHARGE.holdS * 0.8; t += 1 / 60) {
      charge.step(1 / 60, light, 1)
    }
    expect(charge.drawn).toBeGreaterThan(0.7)
    return { charge, after: Array.from({ length: 240 }, () => (charge.step(1 / 60, null, 1), charge.drawn)) }
  }

  test('let go it swings past its rest, less each time, and comes to lie still', () => {
    const { after } = held(false)
    const least = Math.min(...after)
    expect(least).toBeLessThan(-0.15)
    expect(least).toBeGreaterThan(-0.7)
    expect(Math.max(...after.slice(after.indexOf(least)))).toBeLessThan(-least)
    expect(after.at(-1)).toBe(0)
  })

  test('a slow page throws it no farther', () => {
    const { charge } = held(false)
    for (let k = 0; k < 40; k++) {
      charge.step(0.1, null, 1)
      expect(Math.abs(charge.drawn)).toBeLessThan(1)
    }
    expect(charge.drawn).toBe(0)
  })

  test('for calm eyes it only goes out', () => {
    const { after } = held(true)
    expect(Math.min(...after)).toBe(0)
    expect(after.every((v, k) => k === 0 || v <= after[k - 1])).toBe(true)
  })
})

describe('space about her', () => {
  test('draws a star nearer that stands beside the bend, and leaves all beyond it as it was', () => {
    const s = new Screen()
    s.size(300, 200)
    s.px32.fill(0xff000000)
    s.ink(190, 100, [255, 255, 255], 1)
    s.ink(280, 100, [255, 255, 255], 1)
    new Lens().bend(s, 150, 100, Object.assign(newBent(), { reach: 90, draws: 14 }))
    const lit = [...Array(300).keys()].filter((x) => (s.px32[100 * 300 + x] & 255) > 200)
    expect(lit.at(-1)).toBe(280)
    expect(lit[0]).toBeGreaterThan(150)
    expect(lit[0]).toBeLessThan(187)
  })

  test('is full of light that runs in to her while she is held, and lies as before when she is let go', () => {
    const { r } = aimed()
    const [was, fuel, year] = [r.screen.px32.slice(), r.needs.fuel, r.link.frame?.worldYear]
    r.input.held = true
    expect(r.until(() => mapOf(r).filling.charge.share > 0.85, 300)).toBe(true)
    expect(changed(r, was, NEAR, FAR)).toBeGreaterThan(150)
    r.input.held = false
    r.until(() => false, 200)
    expect(r.loop.now).toBeInstanceOf(MapScene)
    /* The rounds nobody looked at swell and rest: over one of their breaths the picture is once as it was. */
    expect(r.until(() => changed(r, was, 0, FAR) < 5, LOOKS.breath.s * 60 + 10)).toBe(true)
    expect(r.needs.fuel).toBe(fuel)
    expect((r.link.frame?.worldYear ?? 0) - (year ?? 0)).toBeLessThan(60)
  }, 60_000)

  test('for calm eyes stays as it is: she only glows', () => {
    const { r } = aimed(true)
    const was = r.screen.px32.slice()
    r.input.held = true
    expect(r.until(() => mapOf(r).filling.charge.share > 0.95, 300)).toBe(true)
    expect(changed(r, was, NEAR, FAR)).toBeLessThan(30)
  }, 60_000)

  test('once she is full she holds her breath and goes, held or not', () => {
    const { r, to } = aimed()
    r.input.held = true
    expect(r.until(() => mapOf(r).filling.bound === to, 300)).toBe(true)
    r.input.held = false
    r.input.mx += 90
    r.until(() => false, Math.floor(BREATH_S * 60) - 4)
    expect(mapOf(r).filling.moment).toMatchObject({ share: 1 })
    expect(r.until(() => r.loop.now instanceof Leap, 10)).toBe(true)
    expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
    expect(r.journey.stay?.cradle.hostId).toBe(to.id)
  }, 60_000)
})

describe('the way back from the map', () => {
  const KEYS_BACK = ['KeyM', 'Escape']

  test('is shut in the held breath, and what was pressed then does nothing later', () => {
    for (const key of KEYS_BACK) {
      const { r, to } = aimed()
      const map = mapOf(r)
      r.input.held = true
      expect(r.until(() => map.filling.bound === to, 300)).toBe(true)
      const box = map.at(to)
      r.press(key)
      r.tick()
      expect(Math.hypot(map.at(to).x - box.x, map.at(to).y - box.y)).toBeLessThan(2)
      expect(r.until(() => {
        expect(map.open).toBe(true)
        return r.loop.now instanceof Leap
      }, 60)).toBe(true)
      expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
      expect(r.journey.stay?.cradle.hostId).toBe(to.id)
    }
  }, 60_000)

  test('lets her go at once while she fills, however near she is to full', () => {
    for (const key of KEYS_BACK) {
      const { r } = aimed()
      const map = mapOf(r)
      r.input.held = true
      expect(r.until(() => map.filling.charge.share > 0.9, 300)).toBe(true)
      const { share } = map.filling.charge
      r.press(key)
      r.tick()
      expect(map.filling.charge.share).toBeLessThan(share)
      expect(r.until(() => r.loop.now !== map, 300)).toBe(true)
      expect(r.loop.now).not.toBeInstanceOf(Leap)
      expect(r.needs.fuel).toBeCloseTo(0.9, 3)
    }
  }, 60_000)
})

describe('the view while she is held', () => {
  const [w, h] = [720, 450]

  /* Her place, and the other star's, once the view has come to rest. */
  const rest = (star: { x: number; y: number }, to: { x: number; y: number }): { her: { x: number; y: number }; there: { x: number; y: number }; n: Nearer } => {
    const ship = { x: -25, y: 10 }
    const n = new Nearer(false)
    for (let k = 0; k < 400; k++) {
      n.step(1 / 60, { star, ship, to, pointer: { x: 0, y: 0 }, w, h })
    }
    const at = { x: star.x + n.by.x, y: star.y + n.by.y }
    return { n, her: { x: at.x + ship.x * n.grows, y: at.y + ship.y * n.grows }, there: { x: at.x + to.x * n.opens, y: at.y + to.y * n.opens } }
  }

  test('sets her a third in from the edges and twice as large, the other star in the picture wherever it fits', () => {
    for (const star of [{ x: 40, y: 40 }, { x: 680, y: 40 }, { x: 360, y: 360 }, { x: 360, y: 210 }]) {
      for (let a = 0; a < 6.2; a += 0.4) {
        const { her, there, n } = rest(star, { x: Math.cos(a) * 190, y: Math.sin(a) * 130 })
        expect(her.x).toBeWithin(w / 3 - 0.5, (w * 2) / 3 + 0.5)
        expect(her.y).toBeWithin(h / 3 - 0.5, (h * 2) / 3 + 0.5)
        expect(n.grows).toBeCloseTo(2, 2)
        expect(there.x).toBeWithin(NEARER.edge - 1, w - NEARER.edge + 1)
        expect(there.y).toBeWithin(NEARER.edge - 1, h - NEARER.dash + 1)
      }
    }
    expect(rest({ x: 360, y: 210 }, { x: 60, y: 30 }).n.opens).toBeCloseTo(2, 2)
  })

  test('moves the star out from under the pointer, and it is still that one she fills for and goes to', () => {
    const { r, to } = aimed()
    const { mx, my } = r.input
    const { len } = r.journey.stay?.scene.pose ?? { len: 0 }
    r.input.held = true
    let far = 0
    expect(r.until(() => {
      const { x, y } = mapOf(r).at(to)
      far = Math.max(far, Math.hypot(x - mx, y - my))
      expect(mapOf(r).on).toBe(to)
      return mapOf(r).filling.bound !== null
    }, 300)).toBe(true)
    expect(far).toBeGreaterThan(3 * POINTED.cells)
    expect(r.journey.stay?.scene.pose.len).toBeGreaterThan(1.8 * len)
    expect(mapOf(r).filling.bound).toBe(to)
    expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
    expect(r.journey.stay?.cradle.hostId).toBe(to.id)
  }, 60_000)

  test('does not take another star that comes to lie under a resting pointer', () => {
    const { r, to } = aimed()
    const other = mapOf(r).lights.find((l) => l !== to && l.open) as Light
    r.input.held = true
    r.until(() => mapOf(r).filling.charge.share > 0.5, 300)
    const [a, b] = [mapOf(r).at(to), mapOf(r).at(other)]
    const box = (b.x - a.x) / (other.du - to.du)
    Object.assign(other, { du: other.du + (r.input.mx - b.x) / box, dv: other.dv + (r.input.my - b.y) / box })
    expect(Math.hypot(mapOf(r).at(other).x - r.input.mx, mapOf(r).at(other).y - r.input.my)).toBeLessThan(2)
    r.tick()
    expect([mapOf(r).on, mapOf(r).filling.charge.to]).toEqual([to, to])
    r.input.held = false
    r.tick()
    expect(mapOf(r).on).toBe(to)
  }, 60_000)

  test('fills for the star it was held on, and let go, takes the one the pointer has gone to', () => {
    const { r, to } = aimed()
    const other = mapOf(r).lights.find((l) => l !== to && l.open) as Light
    r.input.held = true
    r.until(() => mapOf(r).filling.charge.share > 0.5, 300)
    for (let k = 0; k < 5; k++) {
      Object.assign(r.input, { mx: mapOf(r).at(other).x, my: mapOf(r).at(other).y })
      r.tick()
      expect([mapOf(r).on, mapOf(r).filling.charge.to]).toEqual([to, to])
    }
    r.input.held = false
    for (let k = 0; k < 12; k++) {
      r.tick()
      expect(mapOf(r).on).toBe(other)
    }
    r.input.held = true
    r.tick()
    expect(mapOf(r).filling.charge.to).toBe(other)
  }, 60_000)

  test('let go, goes back to where it was, and the star under a resting pointer is the same all the while', () => {
    for (const full of [1 / 3, 0.95]) {
      const { r, to } = aimed()
      const was = mapOf(r).at(to)
      r.input.held = true
      expect(r.until(() => mapOf(r).filling.charge.share > full, 300)).toBe(true)
      r.input.held = false
      for (let k = 0; k < 240; k++) {
        r.tick()
        expect(mapOf(r).on).toBe(to)
      }
      expect(mapOf(r).at(to).x).toBeCloseTo(was.x, 3)
      expect(mapOf(r).at(to).y).toBeCloseTo(was.y, 3)
    }
  }, 60_000)

  test('for calm eyes stays where it is', () => {
    const { r, to } = aimed(true)
    const was = mapOf(r).at(to)
    r.input.held = true
    r.until(() => mapOf(r).filling.charge.share > 0.95, 300)
    expect(mapOf(r).at(to)).toEqual(was)
  }, 60_000)
})

describe('her way', () => {
  test('she is thrown off, goes faster and faster, and stops at the end', () => {
    expect([goneAt(-1), goneAt(0), goneAt(1), goneAt(2)]).toEqual([0, 0, 1, 1])
    expect(paceAt(0.8)).toBeGreaterThan(2.5 * paceAt(0.15))
    expect(paceAt(0.15)).toBeGreaterThan(0.15)
    expect(paceAt(1)).toBe(0)
    let was = 0
    for (let u = 0.01; u <= 1; u += 0.01) {
      expect(goneAt(u)).toBeGreaterThan(was)
      was = goneAt(u)
    }
  })

  test('never runs back, not when the years outside keep her for three seconds, nor after', () => {
    const { r } = aimed()
    r.input.held = true
    expect(r.until(() => r.loop.now instanceof Leap, 300)).toBe(true)
    const leap = r.loop.now as unknown as Kept
    const { over } = leap.ports
    let kept = 0
    leap.ports.over = () => (kept >= 3 ? over() : ((kept += 1 / 60), false))
    let was = { gone: 0, more: 0 }
    let speeds: number[] = []
    const places = (): number[] => leap.passing.all.filter((b) => b.star === null).map((b) => leap.passing.place(b, leap.gone, leap.more))
    let at = places()
    while (r.loop.now === (leap as unknown)) {
      const { gone, more } = leap
      expect(gone).toBeGreaterThanOrEqual(was.gone)
      expect(more).toBeGreaterThanOrEqual(was.more)
      const now = places()
      expect(now.every((p, k) => p <= at[k] || p - at[k] > 1)).toBe(true)
      if (kept > 0 && kept < 3) {
        speeds.push(gone + more - was.gone - was.more)
      }
      at = now
      was = { gone, more }
      r.tick()
    }
    speeds = speeds.slice(1)
    expect(speeds.length).toBeGreaterThan(170)
    expect(Math.min(...speeds)).toBeGreaterThan(0.95 * Math.max(...speeds))
    expect(was.more).toBeGreaterThan(0.5)
    expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
  }, 60_000)

  test('stands exactly where the years keep her, though a slow frame would carry her past it', () => {
    const { r } = aimed()
    r.input.held = true
    expect(r.until(() => r.loop.now instanceof Leap, 300)).toBe(true)
    const leap = r.loop.now as unknown as Kept & { t: number; lasts: number; step(dt: number): void }
    leap.ports.over = () => false
    while (leap.more === 0) {
      leap.step(0.05)
    }
    leap.step(0.05)
    expect(leap.t).toBeCloseTo(leap.lasts * LEAP.waits, 9)
  }, 60_000)

  test('costs the same fuel and the same years however it looks, and her hull cools as she falls to the star', () => {
    const ends = [false, true].map((calm) => {
      const { r, to } = aimed(calm)
      const year = r.link.frame?.worldYear ?? 0
      r.input.held = true
      expect(r.until(() => r.loop.now instanceof Leap, 300)).toBe(true)
      r.input.held = false
      expect(r.until(() => r.loop.now instanceof Arrival, 900)).toBe(true)
      expect(r.needs.fuel).toBeCloseTo(fuelAfter(0.9, to.units), 6)
      r.tick()
      const lit = r.journey.stay?.scene.pose.lit ?? -1
      r.until(() => !(r.loop.now instanceof Arrival), 600)
      expect(r.journey.stay?.scene.pose).toMatchObject({ lit: 0, from: -2, to: 2 })
      return { lit, years: (r.link.frame?.worldYear ?? 0) - year }
    })
    expect(ends[0].lit).toBeGreaterThan(0.2)
    expect(ends[1].lit).toBe(0)
    expect(Math.abs(ends[0].years - ends[1].years)).toBeLessThan(60)
  }, 60_000)
})
