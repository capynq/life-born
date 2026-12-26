import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { FindsState } from '../src/story/hands/finds'
import { newStation, type StationKept } from '../src/story/station/kept'
import { standsAt } from '../src/story/station/ofPeople'
import { withStation, type Stations } from '../src/story/station/ofStar'
import { newYard } from '../src/story/station/yard/growth'
import { YARD } from '../src/story/station/yard/growth.constants'
import type { StorySystem, World } from '../src/story/system/storySystem'
import { standInPage } from './helpers/storyRig'
import { MAKERS, onYard, TAKES, type OnYard } from './helpers/yardRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const at = (ships: number): number => YARD.after + TAKES * ships

/* A plate of his sits on one of her open seats, with a gap about it. */
function sits(r: OnYard): number {
  const [seat] = r.yard.seats
  r.yard.plates.take({ x: 700, y: -260 })
  r.yard.plates.set(seat)
  r.go(2)
  expect(r.yard.plates.rim?.seat).toBe(seat)
  return seat
}

describe('the years go on while he is busy with a plate', () => {
  test('one he has on his cord does not hold them, though she is all but done', () => {
    const r = onYard(0.96)
    for (const g = r.yard.make({ x: 0.4, y: -0.7 }); g.next().done !== true;);
    r.yard.plates.take({ x: 100, y: 0 })
    r.go(1)
    expect(r.yard.leaving).not.toBeNull()
    r.year(at(3.3))
    r.go(1)
    expect(r.yard.hull.ship).toBe(3)
    expect(r.yard.leaving).toBeNull()
  })

  test('one on its seat goes with its ship, and cannot be welded to the next', () => {
    const r = onYard(0.6)
    sits(r)
    r.year(at(2.02))
    r.go(1)
    expect(r.yard.hull.ship).toBe(2)
    expect(r.yard.plates.free).toBe(true)
    const { own } = r.kept.yard!
    r.go(1, ['KeyE'])
    expect(r.yard.weld.busy).toBe(false)
    expect(r.kept.yard!.own).toBe(own)
  })

  test('nor is there still a gap where the folk have set theirs by now', () => {
    const r = onYard(0.4)
    const seat = sits(r)
    r.year(at(0.41))
    r.go(1)
    expect(r.yard.hull.on.has(seat)).toBe(false)
    expect(r.yard.plates.rim?.seat).toBe(seat)
    r.year(at(0.9))
    r.go(1)
    expect(r.yard.hull.on.has(seat)).toBe(true)
    expect(r.yard.plates.free).toBe(true)
  })

  test('and a flame that burns as they pass goes out, and gives him back his feet', () => {
    const r = onYard(0.6)
    sits(r)
    const { rim } = r.yard.plates
    r.scene.walker.put(rim!.middle.x, Math.floor(rim!.middle.y) - 40)
    r.go(1)
    r.go(0.6, ['KeyF'])
    expect(r.yard.weld.busy).toBe(true)
    r.year(at(2.02))
    r.go(4)
    expect(r.yard.weld.busy).toBe(false)
    expect(r.kept.yard!.own).toBe(0)
  })
})

const system = (star: number): StorySystem =>
  ({ facts: { starId: star, sysId: 100 + star, planets: [{ slot: 0 }] }, worlds: [{ moon: -1, planet: 0, r: 1 } as World] }) as unknown as StorySystem

describe('what a star has', () => {
  test('a yard is its own people\'s: the next one there begins its own, and none is taken from who still lives', () => {
    const was: StationKept = { ...newStation(0, 'yard'), got: ['fuel'], spent: true, yard: { civ: MAKERS.civ, risen: 5, own: 7, ship: 2, set: [1] } }
    expect(standsAt(was, MAKERS, system(1))).toBe(was)
    expect(standsAt(was, null, system(1))).toBe(was)
    const next = standsAt(was, { ...MAKERS, civ: 9, risen: 5e9 }, system(1))
    expect(next).toEqual({ ...newStation(0, 'yard'), yard: newYard(9, 5e9) })
  })

  test('the ruins of the other pilot stay where they are, whoever rises there', () => {
    for (const kind of ['watch', 'relay'] as const) {
      const was = newStation(0, kind)
      expect(standsAt(was, MAKERS, system(1))).toBe(was)
    }
  })

  test('is never built over by a post that was lost elsewhere', () => {
    const kept: StationKept[] = [{ ...newStation(0, 'relay'), got: ['fuel'] }, { ...newStation(0, 'yard'), yard: { ...newYard(3, 0), own: 4 } }]
    for (const station of kept) {
      const grown: Stations = { station: { star: 5, sys: 105, taken: false }, relay: { star: 1, sys: 101, taken: false } }
      const lost = { stands: ({ star }: { star: number }): boolean => star !== 5 }
      const finds = { station } as FindsState
      expect(withStation(grown, system(1), finds, { fresh: false, ...lost }).station).toBe(station)
      expect(withStation(grown, system(2), {} as FindsState, { fresh: true, ...lost }).station?.kind).toBe('watch')
      expect(grown.station?.star).toBe(2)
      expect(grown.relay?.star).toBe(1)
    }
  })
})
