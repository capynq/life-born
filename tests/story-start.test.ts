import { afterEach, describe, expect, mock, test } from 'bun:test'
import { loadGraph } from '../scripts/checks/graph'
import type { Touch } from '../src/app/touch/touch'
import type { BootPlan } from '../src/save/boot'
import type { StartEnv } from '../src/save/startup'
import { Matter } from '../src/story/sky/matter'
import { CradleSeeker, firstLook, type Found } from '../src/story/start/cradle'
import { foundIn } from '../src/story/start/wait/foundIn'
import type { FrameData } from '../src/worker/protocol'
import { firstStar, openAge600 } from './helpers/storyStar'

const { frame, seed } = openAge600()

describe('the first star', () => {
  test('it is a real star of the run with a wet world, the same at every look', () => {
    const a = firstStar(frame, seed)
    expect(a.cradle.wet).toBeGreaterThanOrEqual(0)
    expect([...frame.id.subarray(0, frame.count)]).toContain(a.cradle.hostId)
    expect(firstStar(frame, seed).cradle).toEqual(a.cradle)
  })

  test('looks come at even years only, so a seed always finds the same star', () => {
    expect([0, 9.99e8, 1e9, 1.01e9, 2.35e9].map((year) => firstLook(year))).toEqual([1e9, 1e9, 1e9, 1.1e9, 2.4e9])
  })

  test('it asks once at each look and runs on while it waits; the star is handed on once', async () => {
    const asked: number[] = []
    const first = firstStar(frame, seed)
    const { cradle } = first
    const seeker = new CradleSeeker(seed, (f) => {
      asked.push(f.worldYear)
      return Promise.resolve(asked.length < 2 ? null : first)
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
    const seeker = new CradleSeeker(seed, () => Promise.resolve({ ...firstStar(frame, seed), cradle: { ...firstStar(frame, seed).cradle, hostId: -7 } }))
    const there = { ...frame, worldYear: 1e9, runTo: 1e9 }
    seeker.look({ ...there, runTo: -1 })
    seeker.look(there)
    await Bun.sleep(0)
    expect(seeker.look(there)).toBeNull()
  })

  test('a slow machine and a fast one find the same worlds at the same moment', async () => {
    const answered = async (of: number, waits: number, quick: number): Promise<Found> => {
      const answers: (() => void)[] = []
      const seeker = new CradleSeeker(of, (f) => new Promise((done) => {
        const found = structuredClone(foundIn({ ...f, worldYear: frame.worldYear }, of))
        answers.push(() => done(found))
      }))
      seeker.look({ ...frame, worldYear: 9e8, runTo: -1 })
      for (let k = 0; k < 20; k++) {
        if (k === waits) {
          answers.forEach((done) => done())
          await Bun.sleep(0)
        }
        const found = seeker.look({ ...frame, time: frame.time + k * quick, worldYear: 1e9 + k * 1e6, runTo: k === 0 ? 1e9 : 1.1e9 })
        if (found !== null) {
          return found
        }
      }
      throw new Error('no star was handed on')
    }
    for (const of of [1, 2, 3, 4, 8]) {
      const slow = await answered(of, 9, 0.01)
      expect(slow.since).toBe(frame.time)
      expect(await answered(of, 1, 0.2)).toEqual(slow)
      expect(slow).toEqual(foundIn(frame, of) as Found)
    }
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
  const plays = (): unknown => started.push('story')
  let begins = plays
  void mock.module('../src/story/startStory', () => ({ startStory: () => begins() }))
  const real = globalThis.location
  const at = (search: string): void => {
    Object.assign(globalThis, { location: { search } })
  }
  afterEach(() => {
    Object.assign(globalThis, { location: real })
    started.length = 0
    begins = plays
  })
  const fresh = { kind: 'fresh', seed: 1, options: {} } as unknown as BootPlan
  const kept = { kind: 'resume' } as unknown as BootPlan
  const touched: number[] = []
  const touchOf = (seed: number): Touch => {
    touched.push(seed)
    return {} as Touch
  }
  const opened = async (plan: BootPlan, mode: StartEnv['mode'], search = ''): Promise<string[]> => {
    at(search)
    const { byMode } = await import('../src/story/door')
    byMode(() => started.push('explore'), touchOf, () => undefined)(plan, { mode } as StartEnv)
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
    /* The scene of the touch is for a new one alone. */
    expect(touched).toEqual([1, 1])
  })

  test('a Story that cannot start takes the scene away and says so, once; one that is slow leaves it standing', async () => {
    at('')
    const { byMode } = await import('../src/story/door')
    const told: unknown[] = []
    const run = async (start: () => unknown): Promise<void> => {
      begins = start
      byMode(() => undefined, () => ({ end: () => told.push('end') }) as unknown as Touch, (error) => told.push(error))(fresh, { mode: 'story' } as StartEnv)
      await Bun.sleep(5)
    }
    await run(() => new Promise(() => undefined))
    expect(told).toEqual([])
    const fault = new Error('no worker')
    await run(() => Promise.reject(fault))
    expect(told).toEqual(['end', fault])
  })
})

test('Explore loads nothing of Story: only main.ts knows the door, and the door loads the rest when it is asked', () => {
  const { modules } = loadGraph(new URL('..', import.meta.url).pathname)
  const into = [...modules].flatMap(([file, m]) => (file.startsWith('src/') && !file.startsWith('src/story/') ? m.edges.filter((e) => !e.typeOnly && e.to.startsWith('src/story/')).map((e) => `${file} -> ${e.to}`) : []))
  expect(into).toEqual(['src/main.ts -> src/story/door.ts'])
  const door = modules.get('src/story/door.ts')?.edges.filter((e) => !e.typeOnly) ?? []
  expect(door.map((e) => [e.to, e.kind])).toEqual([['src/story/startStory.ts', 'dynamic']])
})
