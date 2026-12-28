import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Flight } from '../src/story/flight/flight'
import { Needs } from '../src/story/flight/needs'
import { Finds, noFinds } from '../src/story/hands/finds'
import { Charge } from '../src/story/jump/charge'
import { CHARGE, FUEL } from '../src/story/jump/jump.constants'
import { landfall } from '../src/story/jump/landfall'
import { Passage } from '../src/story/jump/passage'
import { fuelAfter } from '../src/story/jump/price'
import { thereAt } from '../src/story/jump/there'
import { Lore } from '../src/story/lore/lore'
import { Chart } from '../src/story/map/stars/chart'
import { noteOf } from '../src/story/map/stars/noted'
import type { Light } from '../src/story/map/stars/reach'
import { piecesOf } from '../src/story/keep/logbook'
import { starFactsAt } from '../src/story/system/starFacts'
import { storySystemOf } from '../src/story/system/storySystem'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const light = (id: number): Light => ({ id, du: 0.1, dv: 0, units: 50, suns: 1, kind: Kind.Star, open: true })

describe('the charge', () => {
  const hold = (charge: Charge, on: Light | null, seconds: number, fuel = 1): number => {
    let full = 0
    for (let t = 0; t < seconds; t += 1 / 60) {
      full += charge.step(1 / 60, on, fuel) ? 1 : 0
    }
    return full
  }

  test('is full only after the whole hold, and let go it is called off', () => {
    const charge = new Charge()
    expect(hold(charge, light(1), CHARGE.holdS * 0.9)).toBe(0)
    hold(charge, null, CHARGE.holdS)
    expect(charge.share).toBe(0)
    expect(hold(charge, light(1), CHARGE.holdS * 0.9)).toBe(0)
    expect(hold(charge, light(1), CHARGE.holdS * 0.2)).toBeGreaterThan(0)
  })

  test('begins again on another star, and an empty tank only takes longer', () => {
    const charge = new Charge()
    hold(charge, light(1), CHARGE.holdS * 0.9)
    expect(hold(charge, light(2), CHARGE.holdS * 0.5)).toBe(0)
    expect(hold(new Charge(), light(1), CHARGE.holdS + CHARGE.dryS + 0.1, 0)).toBeGreaterThan(0)
  })
})

describe('the price', () => {
  test('a longer way takes more, and what is left at the end is never taken', () => {
    expect(fuelAfter(1, 50)).toBeGreaterThan(fuelAfter(1, 200))
    expect(fuelAfter(1, 50)).toBeLessThan(1 - FUEL.least)
    expect(FUEL.keeps).toBe(0.2)
    expect(fuelAfter(0.25, 9999)).toBe(0.2)
    expect(fuelAfter(0.03, 9999)).toBe(0.03)
    expect(fuelAfter(1, 9999)).toBeCloseTo(1 - FUEL.least - FUEL.far, 6)
    expect(fuelAfter(0, 9999)).toBe(0)
  })

  test('the years are asked for once and end on the exact year', () => {
    const { host } = openAge600()
    const from = host.snapshot(0).frame.worldYear
    const asked: number[] = []
    const passage = new Passage({ sleep: (year) => { asked.push(year); host.handle({ type: 'runTo', year }) } }, from, 1600)
    expect(asked).toEqual([Math.ceil(from) + 1600])
    expect(passage.over(host.snapshot(0).frame)).toBe(false)
    let rounds = 0
    while (!passage.over(host.snapshot(0).frame) && rounds++ < 5000) {
      host.advance(16)
    }
    for (let k = 0; k < 30; k++) {
      host.advance(16)
    }
    expect(host.snapshot(0).frame.worldYear).toBe(Math.ceil(from) + 1600)
    expect(asked.length).toBe(1)
  })
})

describe('a star she comes to', () => {
  const { frame, seed } = openAge600()
  const found = firstStar(frame, seed)

  test('without a world holds her at rest, out of its heat and off its pull', () => {
    const system = { ...flownSystem(found), worlds: [] }
    for (const way of [0, 1, 2, 3, -1, -2, -3]) {
      const flight = new Flight(system, new Needs())
      landfall(flight, way, 720, 450)
      const { x, y } = flight.ship
      expect(Math.hypot(x, y)).toBeGreaterThan(system.sunR * 2.8)
      const still = { mx: 0, my: 0, held: false, down: () => 0, click: () => false }
      for (let t = 0; t < 20; t += 1 / 60) {
        flight.step(1 / 60, still, 720, 450)
      }
      expect(Math.hypot(flight.ship.x, flight.ship.y)).toBeGreaterThan(system.sunR * 1.2)
    }
  })

  test('lets her reach a world, and the sun that fills her tank, with the least a leap leaves and with nothing at all', () => {
    const stars = [...frame.id.subarray(0, frame.count).keys()].filter((i) => frame.kind[i] === Kind.Star).slice(0, 60)
    const systems = stars.map((i) => storySystemOf(starFactsAt(frame, seed, i), () => 0)).filter((s) => s.worlds.length > 0)
    expect(systems.length).toBeGreaterThan(20)
    for (const system of systems) {
      for (const fuel of [FUEL.keeps, 0]) {
        const needs = new Needs()
        const flight = new Flight(system, needs)
        landfall(flight, 1, 720, 450)
        needs.fuel = fuel
        for (let t = 0; t < 180 && needs.fuel < 0.7; t += 1 / 30) {
          const { x, y, heading } = flight.ship
          const off = Math.hypot(x, y) / system.sunR
          const turn = Math.sin(Math.atan2(-y, -x) - heading)
          flight.step(1 / 30, { mx: 0, my: 0, held: false, click: () => false, down: (code) => (code === 'KeyW' && off > 2 && Math.abs(turn) < 0.5) || (code === 'KeyS' && off < 1.8) || (code === 'KeyD' && turn > 0.1) || (code === 'KeyA' && turn < -0.1) ? 1 : 0 }, 720, 450)
        }
        expect(needs.fuel).toBeGreaterThanOrEqual(0.7)
      }
    }
  }, 60_000)

  test('what she knows and what her ship can do outlive the page', () => {
    const chart = new Chart()
    chart.keep(noteOf({ cradle: found.cradle, since: found.since, turn: null, facts: found.facts, finds: new Finds(noFinds({ slot: 2, moon: -1, spot: 7 }), new Lore()), dead: false, year: 8, on: found.cradle.wet, peopled: () => false, lakes: () => null }, undefined))
    chart.read(77, [false, true], 9)
    const needs = new Needs()
    const flight = new Flight(flownSystem(found), needs)
    const story = { cradle: found.cradle, since: found.since, turn: null, flight: flight.state, needs: needs.state, grown: { jump: true }, chart: chart.state }
    const kept = structuredClone(piecesOf({ story, view: { x: 0, y: 0, zoom: 1 } })).story
    expect(kept?.grown).toEqual({ jump: true })
    const again = new Chart()
    again.restore(kept?.chart ?? [])
    expect(again.state).toEqual(chart.state)
    expect(again.been(found.cradle.hostId)).toBe(true)
    expect(again.been(77)).toBe(false)
  })
})

describe('a star she comes back to', () => {
  const { host, frame, seed } = openAge600()
  const found = firstStar(frame, seed)
  const home = found.cradle.hostId
  const other = [...frame.id.subarray(0, frame.count)].find((id, i) => frame.kind[i] === Kind.Star && id !== home) ?? -1
  const ground = { sysId: found.cradle.sysId, slot: found.cradle.wet, moon: -1, spot: 40 }

  function left(id: number, cradle = found.cradle, since = found.since): { chart: Chart; finds: Finds } {
    const finds = new Finds(noFinds(id === home ? { slot: found.cradle.wet, moon: -1, spot: -1 } : null), new Lore())
    expect(finds.hasWreck(ground)).toBe(id === home)
    finds.take(ground, 3)
    finds.take(ground, 11)
    finds.tell('hull')
    const chart = new Chart()
    chart.keep(noteOf({ cradle, since, turn: 1.25, facts: found.facts, finds, dead: false, year: 8, on: -1, peopled: () => false, lakes: () => null }, undefined))
    return { chart, finds }
  }

  test('is as she left it, 3,000 years on: the old ship, what was taken, its cradle and its time', () => {
    const { chart, finds } = left(home)
    const kept = new Chart()
    kept.restore(structuredClone(chart.state))
    const year = Math.ceil(frame.worldYear) + 3000
    host.handle({ type: 'runTo', year })
    for (let k = 0; k < 5000 && host.snapshot(0).frame.worldYear < year; k++) {
      host.advance(16)
    }
    const later = host.snapshot(0).frame
    expect(later.worldYear).toBe(year)
    const there = thereAt(later, seed, home, kept.of(home))
    expect(there?.cradle).toEqual(found.cradle)
    expect(there?.since).toBe(found.since)
    expect(there?.turn).toBe(1.25)
    expect(there?.finds).toEqual(finds.state)
    const again = new Finds(there?.finds ?? noFinds(null), new Lore())
    expect(again.spotOn(found.cradle.wet, -1)).toBe(40)
    expect([again.gone(ground, 3), again.gone(ground, 11), again.gone(ground, 4)]).toEqual([true, true, false])
    expect(there?.facts.planets.map((p) => [p.slot, p.angle])).toEqual(found.facts.planets.map((p) => [p.slot, p.angle]))
  })

  test('has made of the place what lay by their fires when she left', () => {
    const { chart } = left(home)
    const was = chart.of(home)
    const finds = { ...(was?.finds ?? noFinds(null)), fresh: { 'a:1': [{ item: { kind: 'water' as const, shape: 0, id: -1 }, by: 3, role: 'carrier' as const }] } }
    const there = thereAt(host.snapshot(0).frame, seed, home, { ...was, finds })
    expect(there?.finds.given).toEqual({ 'a:1': { 3: 'carrier' } })
    expect(there?.finds.fresh).toBeUndefined()
  })

  test('so is every other she was at, and a new one holds nothing of the first', () => {
    const first = thereAt(frame, seed, other, undefined)
    expect(first?.finds).toEqual(noFinds(null))
    expect(first?.since).toBe(frame.time)
    const { chart, finds } = left(other, first?.cradle, 12)
    const back = thereAt(frame, seed, other, chart.of(other))
    expect(back?.finds).toEqual(finds.state)
    expect(back?.since).toBe(12)
    expect(back?.cradle).toEqual(first?.cradle)
  })

  test('one that shines on with the worlds of another has none of her places, and still what she took of the old ones', () => {
    const { chart } = left(home)
    const was = chart.of(home)
    const finds = { ...(was?.finds ?? noFinds(null)), cleft: { slot: found.cradle.wet, moon: -1, south: false, spot: 40 } }
    const other = { ...was, finds, cradle: { ...found.cradle, sysId: found.cradle.sysId + 1 } }
    const there = thereAt(host.snapshot(0).frame, seed, home, other)
    expect(there?.cradle).toEqual({ ...found.cradle, wet: -1, dead: -1, giant: -1, belt: false })
    expect([there?.turn, there?.finds.wreck, there?.finds.cleft]).toEqual([null, null, undefined])
    expect(there?.finds.taken).toEqual(was?.finds?.taken ?? [])
  })

  test('one that is gone is no place to come to', () => {
    expect(thereAt(frame, seed, -5, undefined)).toBeNull()
  })
})
