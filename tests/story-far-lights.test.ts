import { describe, expect, test } from 'bun:test'
import { Screen } from '../src/story/base/screen'
import { Flight } from '../src/story/flight/flight'
import { LINE } from '../src/story/hints/hints.constants'
import { paintLine } from '../src/story/hints/paintHints'
import type { World } from '../src/story/system/storySystem'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const [W, H] = [720, 450]
const { frame, seed } = openAge600()
const { system } = new Flight(flownSystem(firstStar(frame, seed)))
const moon = system.worlds.find((w) => w.parent !== null)!
const planet = moon.parent!
const other = system.worlds.find((w) => w.parent === null && w !== planet)!

/* She stands `x`, `y` from the middle of a world. */
const by = (w: World, x: number, y: number): Flight => {
  const flight = new Flight(system)
  flight.restore({ t: 0, by: { slot: system.facts.planets[w.planet].slot, moon: w.moon }, x, y, vx: 0, vy: 0, heading: 0 }, W, H)
  flight.view(0, W, H)
  return flight
}
/* On the side of the planet its moon is not. */
const behind = (): Flight => {
  const far = Math.hypot(moon.x - planet.x, moon.y - planet.y)
  return by(planet, ((planet.x - moon.x) / far) * planet.r * 1.7, ((planet.y - moon.y) / far) * planet.r * 1.7)
}

describe('the light of a moon out of the picture', () => {
  test('stands at the edge while its planet is seen, and a click on it goes to the moon', () => {
    const { far, lens } = behind()
    expect(lens.sees(planet.x, planet.y, planet.r)).toBe(true)
    expect(lens.sees(moon.x, moon.y, moon.r)).toBe(false)
    const light = far.of(moon)!
    expect(light.world).toBe(moon)
    expect(Math.min(light.x, light.y, W - light.x, H - light.y)).toBeLessThan(60)
    expect(far.under(light.x, light.y)?.world).toBe(moon)
  })
  test('is its planet\'s from afar, unless she looks for that moon: then both stand there, and each can be clicked', () => {
    const flight = by(other, other.r * 1.6, 0)
    const { far, lens } = flight
    expect(lens.sees(planet.x, planet.y, planet.r)).toBe(false)
    expect(far.of(moon)?.world).toBe(planet)
    far.sought = [null, moon]
    flight.view(0, W, H)
    const [a, b] = [far.of(moon)!, far.of(planet)!]
    expect([a.world, b.world]).toEqual([moon, planet])
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(12)
    expect(far.under(a.x, a.y)?.world).toBe(moon)
    expect(far.under(b.x, b.y)?.world).toBe(planet)
    expect(far.all.filter((e) => e.shown && e.by !== null).map((e) => e.world)).toEqual([moon])
  })
  test('is none while one sees the moon itself', () => {
    expect(by(moon, moon.r * 2, 0).far.of(moon)).toBeNull()
  })
})

test('no light stands under the row of keys', () => {
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2
    const { far } = by(planet, Math.cos(a) * planet.r * 3, Math.sin(a) * planet.r * 3)
    expect(far.all.filter((e) => e.shown && e.x < 270 && e.y < 36)).toEqual([])
  }
})

test('the row of keys has its own dark ground on snow, and leaves the rest of the picture alone', () => {
  const p = new Screen()
  p.size(W, H, false)
  p.px32.fill(0xffffffff)
  paintLine(p, 'foot', 1)
  const bright = (x: number, y: number): number => p.px[(y * W + x) * 4]
  const mid = LINE.y + 16
  expect(bright(LINE.x - 2, mid)).toBeLessThan(200)
  expect(Array.from({ length: 200 }, (_, x) => bright(LINE.x + x, mid)).filter((v) => v < 200).length).toBeGreaterThan(130)
  expect(bright(W / 2 + 40, mid)).toBe(255)
  expect(bright(100, 60)).toBe(255)
})
