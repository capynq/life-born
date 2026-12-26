import { describe, expect, test } from 'bun:test'
import { Flight } from '../src/story/flight/flight'
import type { Hands } from '../src/story/flight/pilot'
import { starFactsAt } from '../src/story/system/starFacts'
import type { World } from '../src/story/system/storySystem'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const W = 720
const H = 450
const DT = 1 / 60
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)

/* Hands that hold these keys, or click once. */
class Play implements Hands {
  keys = new Set<string>()
  held = false
  mx = 0
  my = 0
  private clicked = false
  down = (first: string, second = first): number => (this.keys.has(first) || this.keys.has(second) ? 1 : 0)
  click(): boolean {
    const was = this.clicked
    this.clicked = false
    return was
  }
  at(x: number, y: number): void {
    this.mx = x
    this.my = y
    this.clicked = true
  }
}

function begin(): { flight: Flight; play: Play; run: (s: number, each?: () => boolean) => number } {
  const flight = new Flight(flownSystem(found))
  const home = flight.system.worlds.find((w) => w.parent === null && flight.system.facts.planets[w.planet].slot === found.cradle.wet) ?? flight.system.worlds[0]
  flight.berth(home, W, H)
  const play = new Play()
  const run = (s: number, each = (): boolean => false): number => {
    let t = 0
    while (t < s && !each()) {
      flight.step(DT, play, W, H)
      t += DT
    }
    return t
  }
  return { flight, play, run }
}

const along = (f: Flight): number => (f.ship.vx - f.ship.field.vx) * Math.cos(f.ship.heading) + (f.ship.vy - f.ship.field.vy) * Math.sin(f.ship.heading)

describe('her flight', () => {
  test('W drives her along her nose, S brakes and then backs', () => {
    const { flight, play, run } = begin()
    play.keys.add('KeyW')
    run(1.5)
    const fast = along(flight)
    expect(fast).toBeGreaterThan(40)
    play.keys = new Set(['KeyS'])
    run(4)
    expect(along(flight)).toBeLessThan(0)
  })

  test('D turns her right, A left, and the hurt fin makes the two unlike', () => {
    const turned = (key: string): number => {
      const { flight, play, run } = begin()
      const was = flight.ship.heading
      play.keys.add(key)
      run(0.6)
      return flight.ship.heading - was
    }
    const right = turned('KeyD')
    const left = turned('KeyA')
    expect(right).toBeGreaterThan(0.2)
    expect(left).toBeLessThan(-0.2)
    expect(Math.abs(right + left)).toBeGreaterThan(0.05)
  })

  test('Shift takes her faster than W', () => {
    const speed = (keys: string[]): number => {
      const { flight, play, run } = begin()
      play.keys = new Set(keys)
      run(2)
      return flight.ship.speed
    }
    expect(speed(['ShiftLeft'])).toBeGreaterThan(speed(['KeyW']) * 1.2)
  })

  test('a click flies there and she stands; a key takes over at once', () => {
    const { flight, play, run } = begin()
    play.at(500, 120)
    run(DT)
    const { goal } = flight.pilot
    expect(goal).not.toBeNull()
    expect(run(15, () => flight.pilot.goal === null)).toBeLessThan(14)
    expect(flight.ship.speed).toBeLessThan(46)
    play.at(100, 100)
    run(0.3)
    play.keys.add('KeyA')
    run(DT)
    expect(flight.pilot.goal).toBeNull()
  })

  test('a click on a world beside her brings her over it, however small it is, so that the next one takes her down', () => {
    for (const r of [8, 14, 22, 30, 54]) {
      for (const [u, v] of [[0, 0], [0.8, 0], [-0.6, 0.6], [0, -1.05]]) {
        const { flight, play, run } = begin()
        const { ship, lens, system } = flight
        const world = system.worlds.find((w) => w.parent !== null) ?? system.worlds[0]
        Object.assign(world, { r })
        ship.x = world.x + r * 1.65
        ship.y = world.y
        ship.vx = world.vx
        ship.vy = world.vy
        run(DT)
        play.at(lens.x(world.x + u * r), lens.y(world.y + v * r))
        run(DT)
        expect(flight.pilot.goal?.world).toBe(world)
        expect(run(12, () => flight.pilot.goal === null)).toBeLessThan(8)
        expect(Math.hypot(ship.x - world.x, ship.y - world.y) / r).toBeLessThan(1.5)
      }
    }
  })

  test('told to go to a world, whatever its size and wherever on it or just beside its rim, she comes to rest over it and stays', () => {
    const lost: string[] = []
    for (const r of [8, 10, 14, 18, 30, 54, 67, 72]) {
      for (const share of [0, 0.5, 0.8, 1, 1.1, 1.2]) {
        for (let k = 0; k < 6; k++) {
          const { flight, play, run } = begin()
          const { ship, lens, system } = flight
          const world = system.worlds.find((w) => (w.parent !== null) === r < 30) ?? system.worlds[0]
          Object.assign(world, { r, at0: world.at0 + k * 1.3 })
          run(DT)
          const from = k * 1.05 + 0.4
          ship.x = world.x + Math.cos(from) * r * 2
          ship.y = world.y + Math.sin(from) * r * 2
          ship.vx = world.vx
          ship.vy = world.vy
          run(DT)
          const at = k * 2.1
          play.at(lens.x(world.x + Math.cos(at) * share * r), lens.y(world.y + Math.sin(at) * share * r))
          run(DT)
          if (flight.pilot.goal?.world !== world) {
            continue
          }
          const took = run(12, () => flight.pilot.goal === null)
          let most = 0
          run(6, () => {
            most = Math.max(most, Math.hypot(ship.x - world.x, ship.y - world.y) / r)
            return false
          })
          if (took >= 9 || most > 1.2) {
            lost.push(`r ${r}, ${share} out, way ${k}: ${took.toFixed(1)} s, ${most.toFixed(2)} r`)
          }
        }
      }
    }
    expect(lost).toEqual([])
  })

  test('a moon deep in the stream round its planet has her over it all the same, from every side', () => {
    const facts = starFactsAt(frame, seed, 110)
    for (let k = 0; k < 4; k++) {
      const flight = new Flight(flownSystem({ ...found, facts }))
      const { ship, system, pilot } = flight
      const world = system.worlds[3]
      expect(world.parent).not.toBeNull()
      expect(world.r).toBeLessThan(12)
      world.at0 += k * 1.7
      flight.berth(system.worlds[4], W, H)
      flight.step(DT, new Play(), W, H)
      ship.x = world.x + Math.cos(k * 1.57) * world.r * 2.2
      ship.y = world.y + Math.sin(k * 1.57) * world.r * 2.2
      pilot.goal = { x: Math.cos(k * 2.3) * 0.7 * world.r, y: Math.sin(k * 2.3) * 0.7 * world.r, world }
      let t = 0
      for (; t < 12 && pilot.goal !== null; t += DT) {
        flight.step(DT, new Play(), W, H)
      }
      expect(t).toBeLessThan(9)
      expect(Math.hypot(ship.x - world.x, ship.y - world.y) / world.r).toBeLessThan(1.1)
    }
  })

  test('what she can never come to she lets be after some seconds', () => {
    const { flight, run } = begin()
    const world = flight.system.worlds.find((w) => w.parent !== null) ?? flight.system.worlds[0]
    Object.assign(world, { orbit: 900, rate: 4 })
    flight.pilot.goal = { x: 0, y: 0, world }
    expect(run(5)).toBeGreaterThan(4.9)
    expect(flight.pilot.goal).not.toBeNull()
    expect(run(60, () => flight.pilot.goal === null)).toBeLessThan(45)
  })

  test('a held button is followed: the goal goes where the hand goes', () => {
    const { flight, play, run } = begin()
    play.at(500, 120)
    play.held = true
    run(0.5)
    const first = { ...flight.pilot.goal }
    play.mx = 200
    play.my = 300
    run(0.1)
    expect(flight.pilot.goal).not.toBeNull()
    expect(flight.pilot.goal?.x).not.toBe(first.x)
  })

  test('a slow click on a moon means the moon, though it has gone on from under the hand', () => {
    const { flight, play, run } = begin()
    const moon = flight.system.worlds.find((w) => w.parent !== null) as World
    Object.assign(moon, { orbit: 900, rate: 2 })
    run(1)
    const { lens, pilot } = flight
    play.at(lens.x(moon.x), lens.y(moon.y))
    play.held = true
    run(0.5)
    expect(Math.hypot(lens.x(moon.x) - play.mx, lens.y(moon.y) - play.my)).toBeGreaterThan(moon.r * lens.z * 1.2 + 6)
    expect(pilot.goal?.world).toBe(moon)
    play.mx += 60
    run(0.1)
    expect(pilot.goal?.world).not.toBe(moon)
  })
})

describe('trips', () => {
  const ring = begin().flight.system.worlds.filter((w) => w.parent === null)

  test('between neighbours it takes 6 to 13 seconds, hurt as she is', () => {
    for (let k = 1; k < ring.length; k++) {
      const { flight, run } = begin()
      const worlds: World[] = flight.system.worlds
      const goal = worlds[k]
      const from = worlds[k - 1]
      /* From the neighbour's lee when the two stand at their nearest. */
      goal.at0 = from.at0 = 0.4
      run(DT)
      flight.berth(from, W, H)
      flight.pilot.goal = { x: 0, y: 0, world: goal }
      const s = run(30, () => Math.hypot(goal.x - flight.ship.x, goal.y - flight.ship.y) < goal.r)
      expect(s).toBeGreaterThan(4)
      expect(s).toBeLessThan(13)
    }
  })

  test('the world grows all the way in, and she stays small over it', () => {
    const { flight, run } = begin()
    const goal = flight.system.worlds[ring.length > 1 ? 1 : 0]
    flight.berth(flight.system.worlds[0], W, H)
    run(2)
    flight.pilot.goal = { x: 0, y: 0, world: goal }
    let least = Infinity
    let last = Infinity
    let shrank = 0
    run(30, () => {
      const d = Math.hypot(goal.x - flight.ship.x, goal.y - flight.ship.y)
      const r = goal.r * flight.lens.z
      if (d < goal.r * 4 && d < last) {
        shrank = Math.max(shrank, least === Infinity ? 0 : least - r)
        least = Math.max(least === Infinity ? 0 : least, r)
      }
      last = d
      return flight.pilot.goal === null
    })
    expect(shrank).toBeLessThan(2)
    expect(goal.r * flight.lens.z).toBeGreaterThan(H * 0.3)
    expect(flight.size).toBeLessThan(goal.r * flight.lens.z * 0.35)
  })
})

test('an empty tank and a broken engine make her slow, never stop her', () => {
  const { flight, play, run } = begin()
  flight.needs.fuel = 0
  flight.needs.parts.engine = 0
  play.keys.add('KeyW')
  run(3)
  expect(along(flight)).toBeGreaterThan(10)
})
