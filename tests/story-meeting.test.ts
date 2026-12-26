import { describe, expect, test } from 'bun:test'
import { Flight } from '../src/story/flight/flight'
import { HARD, LIFT } from '../src/story/flight/meeting/meeting.constants'
import type { Hands } from '../src/story/flight/pilot'
import type { World } from '../src/story/system/storySystem'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const W = 720
const H = 450
const DT = 1 / 60
const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const NONE: Hands = { mx: 0, my: 0, held: false, down: () => 0, click: () => false }

/* She stands in the way of a world without gas: `pace` is how fast the two come together, `side` how far off its middle, in radii. */
function meets(pace: number, side = 0): { flight: Flight; world: World; run: (s: number, each?: () => void) => void } {
  const flight = new Flight(flownSystem(found))
  flight.system.anchors.length = 0
  const world = flight.system.worlds.find((w) => w.parent === null && w.gas === 0) as World
  flight.berth(world, W, H)
  const { ship: s } = flight
  Object.assign(s, { x: world.x - world.r * 1.02, y: world.y + world.r * side, vx: world.vx + pace, vy: world.vy, heading: 0, turn: 0 })
  const run = (secs: number, each = (): void => {}): void => {
    for (let t = 0; t < secs; t += DT) {
      flight.step(DT, NONE, W, H)
      each()
    }
  }
  return { flight, world, run }
}

const hurt = (f: Flight): number => 3 - f.needs.parts.window - f.needs.parts.engine - f.needs.parts.fins
const beside = (f: Flight, w: World): number => Math.hypot(f.ship.vx - w.vx, f.ship.vy - w.vy)

describe('a world comes upon her', () => {
  test('slowly: she is lifted over it, seen larger, and goes along with it unhurt', () => {
    const { flight, world, run } = meets(60)
    const [was, len] = [hurt(flight), flight.size]
    let lift = 0
    run(6, () => { lift = Math.max(lift, flight.meeting.lift) })
    expect(lift).toBeGreaterThan(0.9)
    expect(flight.meeting.on).toBe(world)
    expect(flight.size).toBeGreaterThan(len * (1 + LIFT.more * 0.5))
    expect(beside(flight, world)).toBeLessThan(3)
    expect(hurt(flight)).toBeCloseTo(was, 6)
    expect(flight.meeting.struck).toBe(0)
  })

  test('hard: it shakes, hurts by the damage there is, and takes much of her way', () => {
    const { flight, world, run } = meets(HARD.most)
    const was = hurt(flight)
    let shaken = 0
    run(0.3, () => { shaken = Math.max(shaken, Math.abs(flight.meeting.shake.x) + Math.abs(flight.meeting.shake.y)) })
    expect(flight.meeting.struck).toBeGreaterThan(0.5)
    expect(shaken).toBeGreaterThan(1)
    expect(beside(flight, world)).toBeLessThan(HARD.most * 0.6)
    expect(hurt(flight) - was).toBeGreaterThan(HARD.least)
    expect(hurt(flight) - was).toBeLessThanOrEqual(HARD.hurts + 1e-6)
    run(2)
    expect(flight.meeting.shake).toEqual({ x: 0, y: 0 })
  })

  test('it is no trap: under her own engine she is off it again in a few seconds', () => {
    const { flight, world, run } = meets(60)
    run(4)
    const keys: Hands = { ...NONE, down: (a, b) => (a === 'KeyW' || b === 'KeyW' ? 1 : 0) }
    let s = 0
    for (; s < 8 && Math.hypot(flight.ship.x - world.x, flight.ship.y - world.y) < world.r * LIFT.off; s += DT) {
      flight.step(DT, keys, W, H)
    }
    expect(s).toBeLessThan(5)
    run(1)
    expect(flight.meeting.on).toBeNull()
  })

  test('held at a place of her own nothing meets her', () => {
    const { flight, run } = meets(HARD.most)
    const was = hurt(flight)
    flight.system.anchors.push({ x: 0, y: 0, vx: 0, vy: 0, near: 0, holds: true, move: () => {}, calm: () => {}, hold: () => {}, bend: () => {}, aimed: () => null } as never)
    run(0.5)
    expect(flight.meeting.on).toBeNull()
    expect(hurt(flight)).toBeCloseTo(was, 6)
  })
})
