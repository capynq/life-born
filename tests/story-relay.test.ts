import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { Cradle } from '../src/features/acts/cradle'
import { Needs } from '../src/story/flight/needs'
import { noFinds } from '../src/story/hands/finds'
import type { Cue } from '../src/story/hints/cue'
import { Chart, noMarks, type StarNote } from '../src/story/map/stars/chart'
import { HullCues } from '../src/story/station/hullCues'
import { newStation } from '../src/story/station/kept'
import { setInto, withStation, type Stations } from '../src/story/station/ofStar'
import { RELAY } from '../src/story/station/plans/relay'
import { RINGS } from '../src/story/station/relay/relay.constants'
import type { StorySystem, World } from '../src/story/system/storySystem'
import { inside, outside, begun, stayOf } from './helpers/postRig'
import { onFoot, type OnFoot } from './helpers/stationRig'
import { standInPage } from './helpers/storyRig'

let leavePage = (): void => undefined
beforeAll(() => {
  leavePage = standInPage()
})
afterAll(() => leavePage())

const { dock, loads } = RELAY
const { socket } = RELAY.calls!
const TIP = loads.tip!
const relay = (calm = false): OnFoot => onFoot(newStation(0, 'relay'), calm)
const till = (r: OnFoot, seconds: number, met: () => boolean): boolean => {
  r.go(seconds, [], met)
  return met()
}
/* He has the tip, and stands by his ship. */
const carrying = (): OnFoot => {
  const r = relay()
  r.click(TIP.x, TIP.y)
  expect(till(r, 40, () => r.scene.carry.has('tip'))).toBe(true)
  return r
}

describe('by the mouse alone', () => {
  test('he climbs for the tip, sets it on the rod, it calls, and he goes aboard', () => {
    const r = carrying()
    expect(r.scene.relay?.awake).toBe(false)
    r.click(socket.x, socket.y)
    expect(till(r, 60, () => r.scene.relay?.awake === true)).toBe(true)
    expect([r.given, r.did.filter((k) => k !== 'spring' && k !== 'over')]).toEqual([['tip'], ['take', 'set']])
    expect(r.kept.got).toEqual(['tip'])
    r.click(dock.x, dock.y)
    expect(till(r, 60, () => r.home() > 0)).toBe(true)
  }, 60000)
})

test('from anywhere on it one click brings him in', () => {
  for (const [x, y] of [[200, -10], [120, -4], [46, -41], [-140, -2]]) {
    const r = relay()
    r.scene.walker.put(x, y)
    r.go(1)
    r.click(2, -8)
    expect(till(r, 25, () => r.scene.walker.inside)).toBe(true)
  }
}, 60000)

describe('by the keys', () => {
  test('the tip is set on with E, and only near its place', () => {
    const r = carrying()
    r.scene.walker.put(150, -5)
    r.go(0.5)
    r.go(0.1, ['KeyE'])
    r.go(3)
    expect(r.given).toEqual([])
    r.scene.walker.put(212, -12)
    r.go(0.5)
    r.go(0.1, ['KeyE'])
    r.go(3)
    expect(r.given).toEqual(['tip'])
  }, 60000)

  test('a hand with nothing in reach is answered: he shakes his head', () => {
    const r = relay()
    r.scene.walker.put(150, -5)
    r.go(0.5)
    r.go(0.1, ['KeyE'])
    expect(r.scene.walker.nay).toBeGreaterThan(0)
  })

  test('at the foot of the mast its climb is shown beside him, up while the tip is over him, and then the hand', () => {
    const r = relay()
    const take = (): Cue | undefined => new HullCues(r.scene).all().find((k) => k.act === 'take')
    r.scene.walker.put(150, -5)
    r.go(0.5)
    expect(take()).toBeUndefined()
    r.scene.walker.put(78, -40)
    r.go(1)
    r.go(1)
    expect(take()).toMatchObject({ far: true, way: 'hullNear', toward: 'a' })
    r.scene.walker.put(64, -39)
    r.go(0.5)
    const him = r.scene.onPicture(r.scene.walker.middle.x, r.scene.walker.middle.y)
    expect(take()).toMatchObject({ far: true, way: 'mast', toward: 'w', bears: 'tip', film: 'hullTake', x: him.x })
    expect(Math.abs((take()?.y ?? 0) - him.y)).toBeLessThan(90)
    let climbed = false
    r.go(20, ['KeyW'], () => {
      climbed ||= r.scene.walker.body.mode === 'mast'
      return climbed && take()?.far === false
    })
    expect([climbed, take()?.far]).toEqual([true, false])
    r.go(0.1, ['KeyE'])
    r.go(1)
    expect(r.scene.carry.has('tip')).toBe(true)
  }, 60000)

  test('back beside his ship she is what is offered, and soon; at first it is the leap', () => {
    const r = relay()
    const cues = new HullCues(r.scene)
    const all = (): readonly Cue[] => cues.all()
    r.go(0.5)
    expect(all().map((k) => [k.act, k.soon])).toEqual([['aboard', false], ['spring', undefined]])
    r.scene.walker.put(150, -5)
    r.go(0.5)
    all()
    r.scene.walker.put(dock.out, dock.sole)
    r.go(0.5)
    expect(all().map((k) => [k.act, k.soon])).toEqual([['aboard', true]])
  })

  test('he climbs the mast and comes down again', () => {
    const r = relay()
    r.click(TIP.x, TIP.y)
    expect(till(r, 40, () => r.scene.walker.body.mode === 'mast')).toBe(true)
    const low = r.scene.walker.body.y
    r.go(1.5, ['KeyW'])
    expect(r.scene.walker.body.y).toBeLessThan(low - 5)
    r.go(12, ['KeyS'])
    expect(r.scene.walker.body.mode).toBe('stand')
  }, 60000)
})

test('gone aboard with the tip, it is not lost: it hangs in the sail again', () => {
  const r = carrying()
  r.click(dock.x, dock.y)
  expect(till(r, 60, () => r.home() > 0)).toBe(true)
  expect([r.given, r.kept.got]).toEqual([[], []])
  expect(onFoot(r.kept).scene.lying.all.map((k) => k.load)).toContain('tip')
}, 60000)

describe('its call', () => {
  const lit = (r: OnFoot): number => {
    const { px } = r.paint() as unknown as { px: Uint8ClampedArray }
    return px.reduce((sum, v, k) => sum + (k % 4 === 3 ? 0 : v), 0)
  }
  const awake = (calm: boolean): OnFoot => {
    const r = onFoot({ ...newStation(0, 'relay'), got: ['tip'] }, calm)
    r.scene.walker.put(180, -8)
    /* The view is near at once for calm eyes, and the first picture dissolves into it. */
    r.paint()
    r.go(4)
    return r
  }

  test('makes it brighter than it was', () => {
    const dark = relay()
    dark.scene.walker.put(180, -8)
    dark.go(4)
    expect(lit(awake(false))).toBeGreaterThan(lit(dark) * 1.02)
  }, 60000)

  test('goes out slowly, and for calm eyes it stands still', () => {
    expect(RINGS.everyS).toBeGreaterThan(1)
    const r = awake(true)
    const first = lit(r)
    r.go(1.7)
    expect(Math.abs(lit(r) - first) / first).toBeLessThan(0.004)
  }, 60000)
})

describe('where it stands', () => {
  const system = (starId: number, worlds = 2): StorySystem => {
    const planets = Array.from({ length: worlds }, (_, planet) => ({ x: 0, y: 0, r: 10, moon: -1, planet, parent: null }) as unknown as World)
    return { facts: { starId, sysId: starId + 100, planets: planets.map((_, slot) => ({ slot })) }, planets, moons: [], worlds: planets } as unknown as StorySystem
  }
  const at = (grown: Stations, star: number, o: { fresh?: boolean; stands?: boolean; worlds?: number } = {}): string | undefined =>
    withStation(grown, system(star, o.worlds), noFinds(null), { fresh: o.fresh ?? true, stands: () => o.stands ?? true }).station?.kind

  test('at the next star new to her after the post, and nowhere else after that', () => {
    const grown: Stations = {}
    expect(at(grown, 1)).toBe('watch')
    expect(at(grown, 2, { fresh: false })).toBeUndefined()
    expect(at(grown, 3, { worlds: 0 })).toBeUndefined()
    expect(at(grown, 4)).toBe('relay')
    expect(at(grown, 5)).toBeUndefined()
    expect(grown).toEqual({ station: { star: 1, sys: 101, taken: false }, relay: { star: 4, sys: 104, taken: false } })
  })

  test('is given again only when it was lost before it ever called', () => {
    const post = { star: 1, sys: 101, taken: true }
    expect(at({ station: post, relay: { star: 4, sys: 104, taken: false } }, 6, { stands: false })).toBe('relay')
    expect(at({ station: post, relay: { star: 4, sys: 104, taken: true } }, 6, { stands: false })).toBeUndefined()
  })
})

describe('what it tells', () => {
  const note = (id: number, more: Partial<StarNote> = {}): StarNote => ({ id, year: 10, worlds: [], marks: noMarks(), ...more })

  test('covers what an old chart said, and never what she saw herself', () => {
    const chart = new Chart()
    chart.learn([note(1, { year: 3 }), note(2, { year: 3 })])
    chart.keep(note(2, { year: 8, cradle: {} as Cradle }))
    chart.hear([note(1), note(2), note(3)])
    expect([1, 2, 3].map((id) => chart.of(id)?.year)).toEqual([10, 8, 10])
  })

  test('fills neither her tank nor her hold', () => {
    const needs = new Needs()
    const was = [needs.fuel, needs.hold.length]
    setInto('tip', needs, { learn: () => undefined, hear: () => undefined })
    expect([needs.fuel, needs.hold.length]).toEqual(was)
  })
})

describe('in the Story', () => {
  const story = (): ReturnType<typeof outside> => outside(begun({ grown: { jump: true, station: { star: -1, sys: -1, taken: true } } }))

  test('it stands at a star, and its voice tells of the stars round about as they are now', () => {
    const { r, post } = story()
    const { voyage } = r.journey
    const { station } = post
    expect(station.plan.kind).toBe('relay')
    const star = stayOf(r).cradle.hostId
    expect(voyage.grown.relay).toEqual({ star, sys: stayOf(r).cradle.sysId, taken: false })
    const from = r.link.frame?.worldYear ?? 0
    station.carry.take('tip', socket.x - 9, socket.y, 0)
    station.carry.mend(socket)
    expect(r.until(() => station.relay?.awake === true, 400)).toBe(true)
    expect(voyage.grown.relay?.taken).toBe(true)
    const knows = (): number => voyage.chart.state.length
    const knew = knows()
    expect(r.until(() => knows() > knew + 3, 600)).toBe(true)
    const heard = voyage.chart.state.filter((n) => n.cradle === undefined)
    expect(heard.map((n) => n.year < from)).not.toContain(true)
    const glass = voyage.around(star)
    expect(glass.length).toBeGreaterThan(3)
    expect(Math.max(...glass.map((k) => Math.hypot(k.x, k.y)))).toBeCloseTo(1, 5)
    expect(inside(r.journey).kept()?.story.grown?.relay?.taken).toBe(true)
  }, 60000)
})
