import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { HELD_S, STILL } from '../src/story/base/press.constants'
import { Screen } from '../src/story/base/screen'
import { PLACES, SILL } from '../src/story/dash/dash.constants'
import { canLand } from '../src/story/land/ground/groundWorld'
import { rigPrepsOf } from '../src/story/globes/rigPreps'
import { Echo } from '../src/story/hints/echo/echo'
import type { World } from '../src/story/system/storySystem'
import { paintTouch } from '../src/story/touch/paintTouch'
import { openPage, storyAt, wakeStory } from './helpers/storyPage'
import { firstStar, openAge600 } from './helpers/storyStar'

const DT = 1 / 60
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const picture = new Screen()
picture.size(720, 450, false)
let page: ReturnType<typeof openPage>
beforeAll(() => {
  page = openPage()
})
afterAll(() => page.leave())

type Hand = ReturnType<typeof over>

/* In open space, so many of its radii beside a world with ground or without one, and a real mouse in his hand. */
function over(firm: boolean, aside = 0.3, above = 0) {
  const s = wakeStory(frame, seed, storyAt(found))
  s.input.mouse = true
  s.step(5)
  const { stay } = s.journey
  if (stay === null) {
    throw new Error('she did not come to her star')
  }
  const { landings, scene, finds } = stay
  s.globes.turnOf = () => 0
  const { flight } = scene
  const preps = rigPrepsOf(flight.system)
  const world = flight.system.worlds.filter((w) => canLand(preps[w.id].prep) === firm).sort((a, b) => b.r - a.r).at(0)
  if (world === undefined) {
    throw new Error('no such world')
  }
  flight.put(world, { u: aside, v: -above }, 0)
  s.step(1.5)
  flight.put(world, { u: aside, v: -above }, 0)
  flight.look(720, 450)
  scene.dash.chart.paint(picture)
  const echo = new Echo({ times: () => 0 }, s.input)
  let signs = 0
  const step = (seconds: number): void => {
    for (let t = 0; t < seconds; t += DT) {
      s.step(DT)
      const was = echo.no
      echo.step(DT, landings)
      signs += was === null && echo.no !== null ? 1 : 0
    }
  }
  const { lens } = flight
  const covers = (at: { x: number; y: number }): boolean => Math.hypot(at.x - lens.x(world.x), at.y - lens.y(world.y)) < world.r * lens.z * 0.97
  const on = (u: number, v = 0): { x: number; y: number } => ({ x: lens.x(world.x + u * world.r), y: lens.y(world.y + v * world.r) })
  const mouse = (kind: 'mousedown' | 'mouseup' | 'mousemove', at: { x: number; y: number }, button = 0): void => {
    const e = Object.assign(new Event(kind), { clientX: at.x, clientY: at.y, button })
    void (kind === 'mousedown' ? s.canvas : page.page).dispatchEvent(e)
  }
  return { ...s, landings, scene, flight, finds, world, on, covers, mouse, step, down: () => landings.down, signs: () => signs }
}

const read = ({ finds, flight }: Hand, w: World): boolean => finds.scanned(flight.system.facts.planets[w.planet].slot, w.moon)

describe('a press on the world under her', () => {
  test('lands when it is let go, however long it was under the time of a hold, and not before', () => {
    for (const s of [0, DT, HELD_S / 2, HELD_S - 2 * DT]) {
      const h = over(true)
      const at = h.on(-0.3)
      h.mouse('mousedown', at)
      h.step(s)
      expect(h.down()).toBe(false)
      expect(h.flight.pilot.goal).toBeNull()
      h.mouse('mouseup', at)
      h.landings.step(DT)
      expect(h.down()).toBe(true)
      expect(h.landings.land.fall?.u).toBeCloseTo(-0.3, 1)
    }
  }, 60_000)

  test('scans it when it is held, and does not land then or after', () => {
    const h = over(true)
    const at = h.on(-0.3)
    h.mouse('mousedown', at)
    h.step(HELD_S + 2 * DT)
    expect(h.flight.pilot.looks).toBe(h.world)
    expect(read(h, h.world)).toBe(false)
    h.step(1.6)
    expect(read(h, h.world)).toBe(true)
    h.mouse('mouseup', at)
    h.step(0.5)
    expect([h.down(), h.flight.pilot.looks]).toEqual([false, null])
  }, 60_000)

  test('leaves her hanging where she is while it is held', () => {
    for (const firm of [true, false]) {
      const h = over(firm)
      const { ship } = h.flight
      const off = (): number[] => [ship.x - h.world.x, ship.y - h.world.y]
      const [x, y] = off()
      h.mouse('mousedown', h.on(-0.6))
      h.step(3)
      const [u, v] = off()
      expect(Math.hypot(u - x, v - y)).toBeLessThan(h.world.r * 0.12)
      expect(read(h, h.world)).toBe(true)
    }
  }, 60_000)

  test('leaves no gap between the two: just over the time of a hold it looks', () => {
    const h = over(true)
    h.mouse('mousedown', h.on(-0.3))
    let s = 0
    while (h.flight.pilot.looks === null && s < 1) {
      h.landings.step(DT)
      s += DT
    }
    expect(s).toBeGreaterThan(HELD_S)
    expect(s).toBeLessThan(HELD_S + 2 * DT)
  }, 60_000)

  test('leads her when it moves', () => {
    const h = over(true)
    const at = h.on(-0.3)
    h.mouse('mousedown', at)
    h.step(0.05)
    h.mouse('mousemove', { x: at.x - STILL * 3, y: at.y })
    h.step(2)
    expect([h.flight.pilot.goal === null, h.flight.pilot.looks]).toEqual([false, null])
    h.mouse('mouseup', { x: at.x - STILL * 3, y: at.y })
    h.step(0.1)
    expect(h.down()).toBe(false)
    expect(read(h, h.world)).toBe(false)
  }, 60_000)

  test('is forgotten when the page loses the hand, or another picture comes between', () => {
    const lost = over(true)
    lost.mouse('mousedown', lost.on(-0.3))
    lost.step(0.05)
    page.page.dispatchEvent(new Event('blur'))
    lost.step(0.3)
    const away = over(true)
    away.mouse('mousedown', away.on(-0.3))
    away.landings.step(DT)
    away.landings.fit(picture)
    away.mouse('mouseup', away.on(-0.3))
    away.landings.step(DT)
    expect([lost.down(), away.down()]).toEqual([false, false])
  }, 60_000)

  test('of the right button scans, as anywhere', () => {
    const h = over(true)
    const at = h.on(-0.3)
    h.mouse('mousedown', at, 2)
    h.step(1.6)
    h.mouse('mouseup', at, 2)
    h.step(0.1)
    expect([read(h, h.world), h.down(), h.flight.pilot.goal]).toEqual([true, false, null])
  }, 60_000)
})

test('a button held on a world farther off scans it, and a click there sends her at once', () => {
  const h = over(true, 3)
  h.finds.lore.did('land')
  h.mouse('mousedown', h.on(0))
  h.step(DT)
  expect(h.flight.pilot.goal?.world).toBe(h.world)
  h.step(1.6)
  expect(h.flight.pilot.looks).toBe(h.world)
  expect([read(h, h.world), h.down()]).toEqual([true, false])
  h.step(6)
  expect(Math.hypot(h.flight.ship.x - h.world.x, h.flight.ship.y - h.world.y)).toBeLessThan(h.world.r)
}, 60_000)

describe('the sign that she cannot land', () => {
  test('comes at a short click on the world without ground, once it is let go', () => {
    const h = over(false)
    const at = h.on(-0.3)
    h.mouse('mousedown', at)
    h.step(0.1)
    expect(h.signs()).toBe(0)
    h.mouse('mouseup', at)
    h.step(0.1)
    expect([h.signs(), h.down()]).toEqual([1, false])
  }, 60_000)

  test('comes neither at a hold nor at a drag, nor on a gauge, nor on the button of the map', () => {
    const { chart } = over(false).scene.dash
    const gauge = { x: 360 + PLACES.fuel, y: 450 - SILL.high / 2 }
    for (const [x, held, moved, aside, above] of [[null, HELD_S + 0.1, 0, 0, 1], [null, 0.1, STILL * 2, 0, 1], [gauge, 0.1, 0, 0.7, 1], [chart.at, 0.1, 0, -0.6, 1.3]] as const) {
      const h = over(false, aside, above)
      const at = x ?? h.on(0, -0.3)
      expect(h.covers(at)).toBe(true)
      h.mouse('mousemove', at)
      h.step(DT)
      h.mouse('mousedown', at)
      h.step(held / 2)
      h.mouse('mousemove', { x: at.x + moved, y: at.y })
      h.step(held / 2)
      h.mouse('mouseup', { x: at.x + moved, y: at.y })
      h.step(0.2)
      expect(h.signs()).toBe(0)
    }
  }, 120_000)
})

test('the ring of a press is there at once and fills; for calm eyes it stands still', () => {
  const sum = (f: number | null): number => {
    const s = new Screen()
    s.size(60, 60, false)
    s.px32.fill(0xff000000)
    paintTouch(s, 30, 30, f)
    return s.px32.reduce((n, c) => n + ((c >> 8) & 255), 0)
  }
  expect(sum(0)).toBeGreaterThan(0)
  expect(sum(0.5)).toBeGreaterThan(sum(0))
  expect(sum(1)).toBeGreaterThan(sum(0.5))
  expect(sum(null)).toBeGreaterThan(sum(0))
})
