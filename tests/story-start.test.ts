import { afterEach, describe, expect, mock, test } from 'bun:test'
import { loadGraph } from '../scripts/checks/graph'
import type { BootPlan } from '../src/save/boot'
import type { StartEnv } from '../src/save/startup'
import { Screen } from '../src/story/base/screen'
import { PACE } from '../src/story/adrift/adrift.constants'
import { Needs } from '../src/story/flight/needs'
import { Matter } from '../src/story/sky/matter'
import { Castaway } from '../src/story/start/castaway'
import { CradleSeeker, firstLook } from '../src/story/start/cradle'
import { Opening, type Left, type OpeningPorts } from '../src/story/start/opening'
import { FALL, RUN, THROWN } from '../src/story/start/start.constants'
import { findCradle } from '../src/features/acts/cradle'
import type { FrameData } from '../src/worker/protocol'
import { firstStar, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()
const screen = new Screen()
screen.size(320, 200, false)

describe('the first star', () => {
  test('it is a real star of the run with a wet world, the same at every look', () => {
    const a = firstStar(frame, seed)
    expect(a.cradle.wet).toBeGreaterThanOrEqual(0)
    expect([...frame.id.subarray(0, frame.count)]).toContain(a.cradle.hostId)
    expect(firstStar(frame, seed).cradle).toEqual(a.cradle)
  })

  test('looks come at even years only, so a seed always finds the same star', () => {
    expect([0, 9.99e8, 1e9, 1.01e9, 2.35e9].map(firstLook)).toEqual([1e9, 1e9, 1e9, 1.1e9, 2.4e9])
  })

  test('it asks once at each look and runs on while it waits; the star is handed on once', async () => {
    const asked: number[] = []
    const { cradle } = firstStar(frame, seed)
    const seeker = new CradleSeeker(seed, (f) => {
      asked.push(f.worldYear)
      return Promise.resolve(asked.length < 2 ? null : cradle)
    })
    const at = (worldYear: number, runTo: number): FrameData => ({ ...frame, worldYear, runTo })
    expect(seeker.look(at(9e8, -1))).toBeNull()
    expect(seeker.stop).toBe(1e9)
    seeker.look(at(1e9, 1e9))
    expect(seeker.stop).toBe(1.1e9)
    seeker.look(at(1e9, 1e9))
    await Bun.sleep(0)
    expect(seeker.look(at(1.05e9, 1.1e9))).toBeNull()
    seeker.look(at(1.1e9, 1.1e9))
    await Bun.sleep(0)
    const found = seeker.look(at(1.1e9, 1.2e9))
    expect(asked).toEqual([1e9, 1.1e9])
    expect(found?.cradle).toEqual(cradle)
    expect(found?.facts.starId).toBe(cradle.hostId)
    expect(seeker.look(at(1.1e9, 1.2e9))).toBeNull()
  })

  test('a star that went in the moment since the look is not taken', async () => {
    const seeker = new CradleSeeker(seed, () => Promise.resolve({ ...firstStar(frame, seed).cradle, hostId: -7 }))
    const there = { ...frame, worldYear: 1e9, runTo: 1e9 }
    seeker.look({ ...there, runTo: -1 })
    seeker.look(there)
    await Bun.sleep(0)
    expect(seeker.look(there)).toBeNull()
  })
})

describe('the ship before she flies', () => {
  test('she falls into the point, smaller all the way, and is gone', () => {
    const ship = new Castaway(false)
    let last = Infinity
    for (let t = 0; t < FALL.waitS + FALL.lastsS; t += 0.1) {
      expect(ship.fall(screen, t, 1)).toBe(true)
      expect(ship.pose.len).toBeLessThanOrEqual(last)
      last = ship.pose.len
    }
    expect(ship.fall(screen, FALL.waitS + FALL.lastsS + 0.01, 1)).toBe(false)
  })

  test('the burst throws her out from its middle, and her own keys turn her', () => {
    const ship = new Castaway(false)
    const needs = new Needs()
    ship.thrown(screen, THROWN.atS + 0.01, 0, needs)
    expect(Math.hypot(ship.pose.x - 160, ship.pose.y - 100)).toBeLessThan(8)
    ship.thrown(screen, THROWN.atS + THROWN.outS, 1, needs)
    expect(Math.hypot(ship.pose.x - 160, ship.pose.y - 100)).toBeGreaterThan(30)
    const turned = (key: string): number => {
      const one = new Castaway(false)
      for (let k = 0; k < 120; k++) {
        one.drift(1 / 60, 30, { down: (a: string) => (a === key ? 1 : 0), held: false, mx: 0, my: 0 })
      }
      return one.pose.heading
    }
    expect(turned('KeyD')).toBeGreaterThan(turned('none') + 0.5)
    expect(turned('KeyA')).toBeLessThan(turned('none') - 0.5)
  })

  test('with reduced motion she does not spin, and the threads about her hang still', () => {
    const keys = (key: string) => ({ down: (k: string) => (k === key ? 1 : 0), held: false, mx: 0, my: 0 })
    const thrown = (calm: boolean, key = '') => {
      const ship = new Castaway(calm)
      const from = ship.pose.heading
      for (let k = 0; k < 90; k++) {
        ship.drift(1 / 60, THROWN.atS + k / 60, keys(key))
      }
      return Math.abs(ship.pose.heading - from)
    }
    expect(thrown(false)).toBeGreaterThan(3)
    expect(thrown(true)).toBe(0)
    expect(thrown(true, 'KeyD')).toBeGreaterThan(0.2)
    const threads = (calm: boolean, seconds: number) => {
      const { stream } = new Castaway(calm)
      stream.step(seconds, null, PACE.drift)
      const s = new Screen()
      s.size(320, 200, false)
      stream.paint(s, 160, 100, 1)
      return Bun.hash(s.px32.buffer)
    }
    expect(threads(true, 1)).toBe(threads(true, 0))
    expect(threads(false, 1)).not.toBe(threads(false, 0))
  })
})

/* An opening whose universe and burst are told by the test. */
function openingRig(): { opening: Opening; sent: string[]; rates: number[]; left: Left[]; world: { age: number; year: number }; press: () => void; run: (s: number) => void } {
  const world = { age: -1, year: 0 }
  let runTo = -1
  const sent: string[] = []
  const rates: number[] = []
  const left: Left[] = []
  let pressed = false
  let began = false
  let wanted = false
  const fx = {
    press: () => {
      wanted = true
    },
    poll: () => {
      const now = wanted && !began
      began = began || wanted
      return now
    },
    bang: () => undefined,
  }
  const matter = new Matter()
  matter.take(frame, 0)
  const ports = {
    link: { matter, seed, get frame() { return { ...frame, worldYear: world.year, runTo } }, get age() { return world.age }, client: { command: (c: { type: string }) => sent.push(c.type) }, tempo: { plain: () => rates.push(1), toward: (year: number, rate: number) => { runTo = year; rates.push(rate) }, rest: () => undefined } },
    universe: { paint: () => undefined },
    burst: { fx, bake: () => undefined, wait: () => undefined, meet: () => undefined, paint: () => undefined },
    input: { mx: 0, my: 0, seen: false, held: false, down: () => 0, took: () => false, click: () => { const was = pressed; pressed = false; return was } },
    needs: new Needs(),
    calm: false,
    ask: (f: FrameData) => Promise.resolve(findCradle(f, seed)),
    cell: () => 1,
    onward: (l: Left) => left.push(l),
  } as unknown as OpeningPorts
  const opening = new Opening(ports)
  opening.fit(screen)
  let clock = 0
  const run = (s: number): void => {
    for (let t = 0; t < s; t += 0.05) {
      clock += 0.05
      opening.step(0.05, clock)
      opening.paint(screen, clock)
    }
  }
  return { opening, sent, rates, left, world, press: () => { pressed = true }, run }
}

describe('from the waiting point to the first star', () => {
  test('nothing begins by itself; one early press is kept until she has fallen in, and bangs once', () => {
    const rig = openingRig()
    rig.run(1)
    rig.press()
    rig.run(1)
    expect(rig.sent).toEqual([])
    rig.run(4)
    expect(rig.sent).toEqual(['bang'])
  })

  test('the burst keeps its own time, then the universe gathers speed, and one star is handed on once', async () => {
    const rig = openingRig()
    rig.press()
    rig.run(5)
    rig.world.age = 0
    rig.run(RUN.afterS - 1)
    expect(Math.max(...rig.rates)).toBe(1)
    rig.run(RUN.most / RUN.gains + 2)
    expect(rig.rates.at(-1)).toBe(RUN.most)
    expect([...rig.rates].sort((a, b) => a - b)).toEqual(rig.rates)
    expect(rig.left.length).toBe(0)
    rig.world.year = 1e9
    rig.run(0.1)
    await Bun.sleep(0)
    rig.run(1)
    expect(rig.left.length).toBe(1)
    expect(rig.left[0].found.facts.planets.length).toBeGreaterThan(1)
  })
})

test('Story keeps nothing of a frame: the simulation may write over it at once', () => {
  const mine = { ...frame, x: frame.x.slice(), y: frame.y.slice(), id: frame.id.slice() }
  const matter = new Matter()
  matter.take(mine, 0)
  const was = matter.now.u.slice(0, 50)
  mine.x.fill(0)
  mine.id.fill(0)
  expect(matter.now.u.slice(0, 50)).toEqual(was)
})

describe('the door', () => {
  const started: string[] = []
  void mock.module('../src/story/startStory', () => ({ startStory: () => started.push('story') }))
  const real = globalThis.location
  const at = (search: string): void => {
    Object.assign(globalThis, { location: { search } })
  }
  afterEach(() => {
    Object.assign(globalThis, { location: real })
    started.length = 0
  })
  const fresh = { kind: 'fresh', seed: 1, options: {} } as unknown as BootPlan
  const kept = { kind: 'resume' } as unknown as BootPlan
  const opened = async (plan: BootPlan, mode: StartEnv['mode'], search = ''): Promise<string[]> => {
    at(search)
    const { byMode } = await import('../src/story/door')
    byMode(() => started.push('explore'), () => undefined)(plan, { mode } as StartEnv)
    await Bun.sleep(5)
    return [...started]
  }

  test('a kept universe opens as what it was saved in, a new one as Story only by its card or its address', async () => {
    expect(await opened(fresh, 'explore')).toEqual(['explore'])
    started.length = 0
    expect(await opened(kept, 'explore', '?mode=story')).toEqual(['explore'])
    started.length = 0
    expect(await opened(fresh, 'story')).toEqual(['story'])
    started.length = 0
    expect(await opened(fresh, 'explore', '?mode=story')).toEqual(['story'])
    started.length = 0
    expect(await opened(kept, 'story')).toEqual(['story'])
  })
})

test('Explore loads nothing of Story: only main.ts knows the door, and the door loads the rest when it is asked', () => {
  const { modules } = loadGraph(new URL('..', import.meta.url).pathname)
  const into = [...modules].flatMap(([file, m]) => (file.startsWith('src/') && !file.startsWith('src/story/') ? m.edges.filter((e) => !e.typeOnly && e.to.startsWith('src/story/')).map((e) => `${file} -> ${e.to}`) : []))
  expect(into).toEqual(['src/main.ts -> src/story/door.ts'])
  const door = modules.get('src/story/door.ts')?.edges.filter((e) => !e.typeOnly) ?? []
  expect(door.map((e) => [e.to, e.kind])).toEqual([['src/story/startStory.ts', 'dynamic']])
})
