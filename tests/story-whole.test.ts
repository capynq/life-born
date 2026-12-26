import { describe, expect, test } from 'bun:test'
import { Input } from '../src/story/flight/input'
import { Flight } from '../src/story/flight/flight'
import type { Hands } from '../src/story/flight/pilot'
import { ChartButton } from '../src/story/dash/chart/chartButton'
import { Screen } from '../src/story/base/screen'
import { WholePaint } from '../src/story/paint/whole/wholePaint'
import type { World } from '../src/story/system/storySystem'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const W = 720
const H = 450
const DT = 1 / 60
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)

class Play implements Hands {
  keys = new Set<string>()
  held = false
  mx = 0
  my = 0
  pressed = false
  down = (first: string, second = first): number => (this.keys.has(first) || this.keys.has(second) ? 1 : 0)
  click(): boolean {
    const was = this.pressed
    this.pressed = false
    return was
  }
}

function begin(): { flight: Flight; play: Play; planets: World[]; run: (seconds: number, each?: () => void) => void } {
  const flight = new Flight(flownSystem(found))
  const play = new Play()
  flight.step(DT, play, W, H)
  const planets = flight.system.worlds.filter(({ parent }) => parent === null).sort((a, b) => a.orbit - b.orbit)
  flight.berth(planets[0], W, H)
  Object.assign(flight.needs.parts, { engine: 1, fins: 1, window: 1 })
  flight.needs.fuel = flight.needs.air = 1
  const run = (seconds: number, each = (): void => undefined): void => {
    for (let t = 0; t < seconds; t += DT) {
      flight.step(DT, play, W, H)
      each()
    }
  }
  return { flight, play, planets, run }
}

describe('the whole system', () => {
  test('the wheel ends at all of it: every world is in the picture, the sun in its middle, and more turning does no more', () => {
    const { flight, planets, run } = begin()
    flight.whole.turn(40)
    run(2)
    const { lens } = flight
    expect(flight.whole.x).toBeCloseTo(1, 3)
    for (const w of planets) {
      const r = lens.wr(w)
      expect(lens.wx(w)).toBeGreaterThan(r)
      expect(lens.wx(w)).toBeLessThan(W - r)
      expect(lens.wy(w)).toBeGreaterThan(r)
      expect(lens.wy(w)).toBeLessThan(H - r)
    }
    expect(Math.abs(lens.x(0) - W / 2)).toBeLessThan(2)
    const { z } = lens
    flight.whole.turn(40)
    run(1)
    expect(flight.lens.z / z).toBeCloseTo(1, 2)
  })

  test('it is one picture that shrinks: no cell jumps, and it ends just where it began', () => {
    const { flight, planets, run } = begin()
    const near = { zoom: flight.lens.z, x: flight.lens.px, y: flight.lens.py }
    let last = near.zoom
    let least = Infinity
    const steady = (): void => {
      least = Math.min(least, flight.lens.z / last, last / flight.lens.z)
      last = flight.lens.z
    }
    flight.whole.turn(40)
    run(1, steady)
    const out = planets.map((w) => Math.sign(flight.lens.wx(w) - flight.lens.px) === Math.sign(w.x - flight.ship.x))
    expect(out.every(Boolean)).toBe(true)
    flight.whole.home()
    run(1.2, steady)
    expect(least).toBeGreaterThan(0.75)
    expect(flight.whole.x).toBe(0)
    expect(flight.lens.z).toBeCloseTo(near.zoom, 2)
    expect(Math.hypot(flight.lens.px - near.x, flight.lens.py - near.y)).toBeLessThan(4)
  })

  test('a click on a world there is her goal, the view comes back to her at once, and she gets there', () => {
    const { flight, play, planets, run } = begin()
    const to = planets[2]
    flight.whole.turn(40)
    run(1.5)
    const was = { x: flight.ship.x, y: flight.ship.y }
    Object.assign(play, { mx: flight.lens.wx(to), my: flight.lens.wy(to), pressed: true })
    run(0.1)
    expect(flight.pilot.goal?.world).toBe(to)
    expect(Math.hypot(flight.ship.x - was.x, flight.ship.y - was.y)).toBeLessThan(60)
    run(0.7)
    expect(flight.whole.open).toBe(false)
    let t = 0
    run(60, () => (t += flight.pilot.goal === null ? 0 : DT))
    expect(t).toBeLessThan(35)
    expect(Math.hypot(flight.ship.x - to.x, flight.ship.y - to.y)).toBeLessThan(to.r * 6)
  })

  test('where nothing may move it is a cut both ways', () => {
    const { flight, run } = begin()
    let cuts = 0
    flight.whole.cut = () => cuts++
    flight.whole.turn(1)
    run(DT)
    expect(flight.whole.x).toBe(1)
    flight.whole.turn(-1)
    run(DT)
    expect(flight.whole.x).toBe(0)
    expect(cuts).toBe(2)
  })
})

test('the rounds are the same cells whether the picture shows all of them or a part', () => {
  const shown = (w: number, h: number, x: number, y: number, z: number): Screen => {
    const s = new Screen()
    s.size(w, h, false)
    s.px32.fill(0xff000000)
    const worlds = system.worlds.filter((k) => k.parent === null)
    new WholePaint({ lens: { all: 1, z, x: () => x, y: () => y }, camera: { far: 1 }, system: { worlds } } as unknown as Flight).rounds(s)
    return s
  }
  const system = flownSystem(found)
  const WIDE = 2400
  for (const [x, y, z] of [[360, 200, 0.1], [-300, 700, 0.2], [900, -120, 0.35]]) {
    const [left, top] = [WIDE / 2 - x, WIDE / 2 - y]
    const all = shown(WIDE, WIDE, WIDE / 2, WIDE / 2, z)
    const part = shown(W, H, x, y, z)
    let differ = 0
    let lit = 0
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const [a, b] = [part.px32[j * W + i], all.px32[(j + top) * WIDE + i + left]]
        differ += a === b ? 0 : 1
        lit += a === 0xff000000 ? 0 : 1
      }
    }
    expect(differ).toBe(0)
    expect(lit).toBeGreaterThan(300)
  }
})

describe('her pace', () => {
  /* Past a world as she flies with W held, from 900 off. */
  const past = (key: string): number => {
    const { flight, play, planets, run } = begin()
    const w = planets[1]
    Object.assign(flight.ship, { x: w.x - 900, y: w.y - w.r * 1.9, vx: w.vx, vy: w.vy, heading: 0 })
    play.keys.add(key)
    let near = Infinity
    let pace = 0
    run(14, () => {
      const d = Math.hypot(flight.ship.x - w.x, flight.ship.y - w.y)
      if (d < near) {
        near = d
        pace = flight.ship.speed
      }
    })
    return pace
  }

  test('by a world she is slow, and a burn is much faster', () => {
    expect(past('KeyW')).toBeLessThan(140)
    expect(past('ShiftLeft')).toBeGreaterThan(200)
  })

  test('across the whole system she takes half a minute, and not much of what she carries', () => {
    const { flight, planets, run } = begin()
    const [from, to] = [planets[planets.length - 1], planets[planets.length - 2]]
    to.at0 = from.at0 + Math.PI
    run(DT)
    flight.berth(from, W, H)
    const { fuel, air } = flight.needs
    flight.pilot.goal = { x: 0, y: 0, world: to }
    let t = 0
    while (flight.pilot.goal !== null && t < 60) {
      run(DT / 2)
      t += DT
    }
    expect(t).toBeGreaterThan(18)
    expect(t).toBeLessThan(33)
    expect(fuel - flight.needs.fuel).toBeLessThan(0.05)
    expect(air - flight.needs.air).toBeLessThan(0.055)
  })
})

describe('the star map\'s button', () => {
  test('a press on it is its own, one beside it is not, and none counts where it cannot be used', () => {
    const chart = new ChartButton()
    const screen = new Screen()
    screen.size(W, H, false)
    const input = { px: 0, py: 0, seen: true, clicked: true, click: () => true, tap: () => true } as unknown as Input
    chart.step(DT, input, true)
    chart.paint(screen)
    const { x, y } = chart.at
    Object.assign(input, { px: x, py: y })
    expect(chart.step(DT, input, true)).toBe(true)
    expect(chart.step(DT, input, false)).toBe(false)
    Object.assign(input, { px: x - 60 })
    expect(chart.step(DT, input, true)).toBe(false)
  })
})
