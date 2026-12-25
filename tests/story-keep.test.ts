import { describe, expect, test } from 'bun:test'
import { memoryStorage } from '../src/save/db'
import { openRecord } from '../src/save/packed'
import { buildRecord, isReadableRecord } from '../src/save/persist'
import { packSave } from '../src/save/packed'
import { Flight } from '../src/story/flight/flight'
import { noFinds } from '../src/story/hands/finds'
import { Needs } from '../src/story/flight/needs'
import { piecesOf } from '../src/story/keep/logbook'
import { lastPlace, notePlace, noteStars } from '../src/story/keep/place'
import type { StoryState } from '../src/story/keep/storyState'
import { starFactsAt } from '../src/story/system/starFacts'
import { systemOf } from '../src/story/play/starWatch'
import { firstStar, flownSystem, openAge600 } from './helpers/storyStar'

const W = 720
const H = 450
const { host, frame, seed } = openAge600()
const found = firstStar(frame, seed)
const still = { mx: 0, my: 0, held: false, down: () => 0, click: () => false }
const burning = { ...still, down: (first: string) => (first === 'KeyW' || first === 'KeyD' ? 1 : 0) }

function flown(seconds: number): { flight: Flight; needs: Needs; story: StoryState } {
  const needs = new Needs()
  const flight = new Flight(flownSystem(found), needs)
  flight.berth(flight.system.worlds[0], W, H)
  for (let t = 0; t < seconds; t += 1 / 60) {
    flight.step(1 / 60, burning, W, H)
  }
  needs.harm('window', 0.2)
  return { flight, needs, story: { cradle: found.cradle, since: found.since, turn: 1.25, flight: flight.state, needs: needs.state, finds: noFinds({ slot: 2, moon: -1, spot: 77 }) } }
}

async function throughSave(story: StoryState): Promise<StoryState | undefined> {
  const stored = buildRecord({
    seed,
    options: { count: 10000, gasFraction: 0.75, darkEnergy: 0 } as never,
    mode: 'story',
    savedAt: 100,
    save: packSave(host.takeSave(0)),
    frame,
    isHabitable: () => false,
    yourStars: 0,
    galaxies: 0,
    pendingFeed: [],
    page: piecesOf({ story, view: { x: 3, y: 4, zoom: 2 } }),
  })
  const record = structuredClone(await openRecord(stored))
  expect(isReadableRecord(record)).toBe(true)
  expect(record.mode).toBe('story')
  return record.page.story
}

describe('a kept Story', () => {
  test('comes back to the same place, with her parts, her load and her worlds as they were', async () => {
    const { flight, needs, story } = flown(8)
    const kept = await throughSave(story)
    expect(kept).toEqual(story)
    const again = new Needs()
    again.restore(story.needs)
    const index = frame.id.subarray(0, frame.count).indexOf(story.cradle.hostId)
    const back = new Flight(systemOf(starFactsAt(frame, seed, index, story.since)), again)
    expect(back.restore(story.flight, W, H)).toBe(true)
    expect(again.state).toEqual(needs.state)
    expect(back.t).toBe(flight.t)
    expect(back.ship.x).toBeCloseTo(flight.ship.x, 6)
    expect(back.ship.y).toBeCloseTo(flight.ship.y, 6)
    expect(back.ship.vx).toBeCloseTo(flight.ship.vx, 6)
    expect(back.ship.heading).toBe(flight.ship.heading)
    expect(back.system.worlds.map((w) => [w.id, w.x, w.y])).toEqual(flight.system.worlds.map((w) => [w.id, w.x, w.y]))
  })

  test('a world that is no more is told, and a star without a dead world or a giant is kept as any', async () => {
    const { flight, story } = flown(1)
    expect(flight.restore({ ...story.flight, by: { slot: 99, moon: -1 } }, W, H)).toBe(false)
    const poor = { ...story, cradle: { ...story.cradle, dead: -1, giant: -1 }, turn: null }
    expect(await throughSave(poor)).toEqual(poor)
  })

  test('the place the page noted itself counts when it is newer and of the same stay', () => {
    const storage = memoryStorage()
    const { story } = flown(0.1)
    const later = { ...story, turn: 2 }
    expect(lastPlace(storage, 'k', 100, story)).toBe(story)
    notePlace(storage, { key: 'k', at: 200, story: later })
    expect(lastPlace(storage, 'k', 100, story)).toEqual(later)
    expect(lastPlace(storage, 'k', 300, story)).toBe(story)
    expect(lastPlace(storage, 'other', 100, story)).toBe(story)
    expect(lastPlace(storage, 'k', 100, { ...story, since: story.since + 1 })?.turn).toBe(1.25)
    expect(lastPlace(storage, 'k', 100, undefined)).toBeUndefined()
    const elsewhere = { ...story, cradle: { ...story.cradle, hostId: story.cradle.hostId + 1 } }
    expect(lastPlace(storage, 'k', 100, elsewhere)).toBe(elsewhere)
  })

  test('with that place come the stars she knew then, and with the save its own', () => {
    const storage = memoryStorage()
    const { story } = flown(0.1)
    const star = (id: number) => ({ id, year: 1, worlds: [true], marks: { water: false, leaf: false, wreck: false, people: false, dead: false } })
    const saved = { ...story, chart: [star(1)] }
    notePlace(storage, { key: 'k', at: 200, story })
    expect(lastPlace(storage, 'k', 100, saved)?.chart).toEqual([star(1)])
    noteStars(storage, { key: 'other', chart: [star(3)] })
    expect(lastPlace(storage, 'k', 100, saved)?.chart).toEqual([star(1)])
    noteStars(storage, { key: 'k', chart: [star(1), star(2)] })
    expect(lastPlace(storage, 'k', 100, saved)?.chart).toEqual([star(1), star(2)])
    expect(lastPlace(storage, 'k', 300, saved)).toBe(saved)
  })
})
