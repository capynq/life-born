import { describe, expect, test } from 'bun:test'
import { Marks } from '../src/story/dash/answer/marks'
import { Flight } from '../src/story/flight/flight'
import { PARTS } from '../src/story/flight/ship.constants'
import { Finds, noFinds } from '../src/story/hands/finds'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const found = firstStar(frame, seed)
const begin = () => {
  const flight = new Flight(flownSystem(found))
  const slotOf = (k: { planet: number }): number => flight.system.facts.planets[k.planet].slot
  const wet = flight.system.worlds.find((w) => w.parent === null && slotOf(w) === found.cradle.wet) ?? flight.system.worlds[0]
  flight.berth(wet, 720, 450)
  const finds = new Finds(noFinds(null))
  const marks = new Marks(flight.system, flight.needs, finds)
  PARTS.forEach((k) => (flight.needs.parts[k] = 1))
  return { flight, finds, marks, wet, slotOf, all: (asked: 'air' | 'fuel' | null = null) => marks.all(flight.lens, flight.far, asked) }
}

describe('the marks by worlds that help', () => {
  test('nothing is told of a world that was not scanned', () => {
    expect(begin().all('air')).toEqual([])
  })
  test('a scanned world of water is marked while air is low or its gauge is pointed at', () => {
    const { flight, finds, marks, wet, slotOf, all } = begin()
    finds.scan(slotOf(wet), -1)
    flight.needs.air = 0.1
    expect(all().map((k) => k.picture)).toEqual(['drop'])
    expect(marks.wanted(flight.ship.x, flight.ship.y)).toBe(wet)
    flight.needs.air = 0.9
    expect(all()).toEqual([])
    expect(marks.wanted(flight.ship.x, flight.ship.y)).toBeNull()
    expect(all('air').map((k) => k.picture)).toEqual(['drop'])
    expect(all('fuel')).toEqual([])
  })
  test('what a world tells is worked out once, and anew when their facts change', () => {
    const { flight, finds, wet, slotOf, all } = begin()
    const { system } = flight
    finds.scan(slotOf(wet), -1)
    flight.needs.air = 0.1
    let reads = 0
    const { starSeed, ...rest } = system.facts
    const counted = (planets = rest.planets) => Object.defineProperty({ ...rest, planets }, 'starSeed', { get: () => (reads++, starSeed) }) as typeof system.facts
    system.facts = counted()
    expect(all()).toHaveLength(1)
    const once = reads
    expect(once).toBeGreaterThan(0)
    for (let k = 0; k < 60; k++) {
      all()
    }
    expect(reads).toBe(once)
    system.facts = counted()
    wet.cls = 'barren'
    expect(all()).toEqual([])
    expect(reads).toBe(once * 2)
  })
  test('the scanned sun is marked for fuel only', () => {
    const { flight, finds, all } = begin()
    finds.scan(null, -1)
    expect(all('air')).toEqual([])
    flight.needs.fuel = 0.1
    expect(all().map((k) => k.picture)).toEqual(['sun'])
  })
})
