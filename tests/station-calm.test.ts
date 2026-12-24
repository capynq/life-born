import { describe, expect, test } from 'bun:test'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import { clearCraftMarks, flowMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { familyOf } from '../src/render/ships/family'
import { clearStationMarks, drawStations, forgetStations, stationMarks } from '../src/render/stations/drawStations'
import { stationAt } from '../src/render/stations/stationOrbit'
import { stationsOf } from '../src/render/stations/stationRule'
import { STAGE } from '../src/systems/civ/config'

/* Stations and ferries at fast clocks (LB-143): the closest globe, 60 frames a second. */

const W = 427
const H = 267
const R = 130
const FPS = 60
const RING = 1.32
const SEED = 9
const fb = new Framebuffer(W, H)
const stations = stationsOf({ stage: STAGE.starfaring, years: 0, age: 0, wealth: 1, ring: 0.7, native: true, ice: false, dark: false, peak: 1, leapt: true })
const towns = Array.from({ length: 30 }, (_, k) => {
  const y = 0.8 * Math.sin(k * 2.4)
  const c = Math.sqrt(1 - y * y)
  return { x: c * Math.cos(k * 1.7), y, z: c * Math.sin(k * 1.7) }
})

interface Seen { x: number; y: number; len: number; hidden: boolean }
interface Told { seen: Map<number, Seen>; stations: { x: number; y: number }[] }

function look(key: number, clock: number, time: number, day: number, ring: number): Told {
  clearDiscs()
  clearCraftMarks()
  clearStationMarks()
  drawStations(fb, { key, seed: SEED, family: familyOf(5, 4, 2), stations, at: { x: W / 2, y: H / 2, r: R }, disc: addDisc(W / 2, H / 2, R), light: 2.5, zoom: 27000, clock, time, alpha: 1, ring, joined: ring > 0 ? 1 : 0, ground: { towns, turns: time / day, day } })
  return { seen: new Map(flowMarks().map((m) => [m.id, { x: m.x, y: m.y, len: m.len, hidden: m.hidden }])), stations: [...stationMarks()].sort((a, b) => a.k - b.k).map((m) => ({ x: m.x, y: m.y })) }
}

let key = 1

/* Runs a home through its clock's speeds, `[speed, seconds]` each, and tells of every frame. */
function run(day: number, ring: number, speeds: [number, number][], each: (now: Told, was: Told, at: number, time: number) => void): void {
  key++
  let time = 40
  let f = 0
  let was = look(key, 0, time, day, ring)
  for (const [speed, seconds] of speeds) {
    for (let k = 0; k < seconds * FPS; k++) {
      f++
      time += speed / FPS
      const now = look(key, f / FPS, time, day, ring)
      each(now, was, f / FPS, time)
      was = now
    }
  }
}

const shown = (t: Told): number => [...t.seen.values()].filter((m) => m.len > 0 && !m.hidden).length
const FAST = [8, 16, 64].flatMap((speed) => [20, 30, 60].flatMap((day) => [0, RING].map((ring) => ({ speed, day, ring }))))

describe('a home whose clock runs fast', () => {
  for (const { speed, day, ring } of FAST) {
    test(`at ${speed}x, a day of ${day}, ${ring > 0 ? 'on a ring' : 'free'}: no ferry is thrown, none lands out of sight, stations go calmly`, () => {
      let most = 0
      let grown = 0
      let station = 0
      let landed = 0
      let unseen = 0
      let least = stations.length
      let flying = 0
      run(day, ring, [[1, 60], [speed, 90], [1, 90], [speed, 5], [1, 60]], (now, was, at) => {
        for (const [id, m] of now.seen) {
          const b = was.seen.get(id)
          if (b === undefined) {
            continue
          }
          if (m.len > 0.5 && b.len > 0.5 && !(m.hidden && b.hidden)) {
            most = Math.max(most, Math.hypot(m.x - b.x, m.y - b.y))
          }
          if (at > 1) {
            grown = Math.max(grown, Math.abs(m.len - b.len))
          }
          if (b.len > 0 && m.len === 0) {
            landed++
            unseen += b.hidden ? 1 : 0
          }
        }
        if (at > 1) {
          least = Math.min(least, now.stations.length)
          now.stations.forEach((s, k) => {
            station = Math.max(station, Math.hypot(s.x - was.stations[k].x, s.y - was.stations[k].y))
          })
        }
        flying += at > 65 && at < 150 ? shown(now) : 0
      })
      expect(most).toBeLessThan(10)
      expect(grown).toBeLessThan(1.5)
      expect(station).toBeLessThan(1.5)
      expect(least).toBe(stations.length)
      expect(landed).toBeGreaterThan(5)
      expect(unseen / landed).toBeLessThan(0.06)
      if (speed / day > 0.16) {
        expect(flying).toBe(0)
      } else {
        expect(flying).toBeGreaterThan(1000)
      }
    }, 30000)
  }

  test('its ferries fade out over a second and come back at a dock or off the ground', () => {
    for (const ring of [0, RING]) {
      let gone = 0
      let before = 0
      let back = 0
      const came = new Set<number>()
      run(30, ring, [[1, 60], [16, 20], [1, 90]], (now, _, at) => {
        before = at <= 60 ? shown(now) : before
        gone = at > 60 && at < 80 && gone === 0 && shown(now) === 0 ? at - 60 : gone
        if (at <= 81) {
          return
        }
        for (const [id, m] of now.seen) {
          if (m.len > 0 && !came.has(id)) {
            came.add(id)
            const still = now.stations.some((s) => Math.hypot(m.x - s.x, m.y - s.y) < 40)
            expect(still || m.len < 1).toBe(true)
          }
        }
        back = Math.max(back, came.size)
      })
      expect(before).toBeGreaterThan(0)
      expect(gone).toBeGreaterThan(0.8)
      expect(gone).toBeLessThan(2.5)
      expect(back).toBeGreaterThanOrEqual(4)
    }
  })

  test('first seen at a fast clock it shows stations and never a ferry', () => {
    let ferries = 0
    let seen = 0
    run(30, RING, [[64, 20]], (now) => {
      ferries += shown(now)
      seen = Math.max(seen, now.stations.length)
    })
    expect([ferries, seen]).toEqual([0, stations.length])
  })

  test('its stations find their place on the ring again', () => {
    let off = Infinity
    run(30, RING, [[1, 10], [64, 20], [1, 60]], (now, _, at, time) => {
      const s = stationAt({ seed: SEED, ring: RING, joined: 1, clock: at, time }, 0, { x: 0, y: 0, z: 0 })
      off = Math.min(...now.stations.map((m) => Math.hypot(m.x - W / 2 - R * s.x, m.y - H / 2 - R * s.y)))
    })
    expect(off).toBeLessThan(0.01)
  })

  test('a pause at a fast clock or in the fade holds the picture', () => {
    for (const held of [0.5, 5]) {
      forgetStations()
      key++
      let time = 40
      let clock = 0
      for (let f = 0; f < (30 + held) * FPS; f++) {
        clock = f / FPS
        time += (clock < 30 ? 1 : 16) / FPS
        look(key, clock, time, 30, RING)
      }
      const a = look(key, clock, time, 30, RING)
      look(key, clock, time, 30, RING)
      expect(look(key, clock, time, 30, RING)).toEqual(a)
    }
  })
})
