import { describe, expect, test } from 'bun:test'
import { PlanetResume, savedPlanetOf } from '../src/app/planetResume'
import type { PageState } from '../src/save/format'
import type { FrameData } from '../src/worker/protocol'

type View = PageState['view']
type Call = { body: { starId: number; planetIndex: number; moonIndex: number | null }; zoom: number; locked: boolean; at: { x: number; y: number } | null }

const frame = {} as FrameData
const view = (over: Partial<View> = {}): View => ({ x: 1, y: 2, zoom: 8000, speed: 1, selectedBody: 7, following: true, ...over })

function fakes(planets: { moons: number }[], lost: (planetIndex: number) => boolean = () => false) {
  const calls: Call[] = []
  const deps = {
    closeUp: {
      resumeAt: (body: Call['body'], zoom: number, locked: boolean, at: Call['at']): void => {
        calls.push({ body, zoom, locked, at })
      },
    },
    lookup: {
      systemAround: () => ({ planets: planets.map((p) => ({ moons: Array.from({ length: p.moons }, () => ({})) })) }),
      focusWorld: (_body: unknown, _frame: unknown, _time: number, out: { x: number; y: number }): boolean => {
        out.x = 1000
        out.y = 2000
        return true
      },
    },
    lost: (_starId: number, planetIndex: number): boolean => lost(planetIndex),
  }
  return { calls, deps: deps as unknown as ConstructorParameters<typeof PlanetResume>[1] }
}

const selectorOn = (index: number, moon: number | null) => ({ planet: { index, name: 'x', moon } }) as unknown as Parameters<typeof savedPlanetOf>[0]

describe('saved planet round trip', () => {
  test('a planet close-up is written, survives a save round trip, and is restored with its lock and zoom', () => {
    const planet = savedPlanetOf(selectorOn(2, null), 7)
    const saved = JSON.parse(JSON.stringify(view({ planet }))) as View
    const { calls, deps } = fakes([{ moons: 0 }, { moons: 0 }, { moons: 0 }])
    new PlanetResume(saved, deps).restore(7, frame)
    expect(calls).toEqual([{ body: { starId: 7, planetIndex: 2, moonIndex: null }, zoom: 8000, locked: true, at: { x: 1000, y: 2000 } }])
  })

  test('a locked restore puts the camera on the planet, not the stale saved pose', () => {
    const { calls, deps } = fakes([{ moons: 0 }])
    new PlanetResume(view({ x: 5, y: 6, planet: { index: 0, moon: null } }), deps).restore(7, frame)
    expect(calls[0]?.at).toEqual({ x: 1000, y: 2000 })
  })

  test('a moon close-up keeps its planet and moon indices', () => {
    const planet = savedPlanetOf(selectorOn(1, 0), 7)
    const saved = JSON.parse(JSON.stringify(view({ planet }))) as View
    const { calls, deps } = fakes([{ moons: 0 }, { moons: 2 }])
    new PlanetResume(saved, deps).restore(7, frame)
    expect(calls[0]?.body).toEqual({ starId: 7, planetIndex: 1, moonIndex: 0 })
  })

  test('a planet selected at system zoom restores the selection without the lock', () => {
    const { calls, deps } = fakes([{ moons: 0 }])
    new PlanetResume(view({ following: false, zoom: 170, planet: { index: 0, moon: null } }), deps).restore(7, frame)
    expect(calls).toEqual([{ body: { starId: 7, planetIndex: 0, moonIndex: null }, zoom: 170, locked: false, at: null }])
  })
})

describe('falls back to the star', () => {
  test('a planet that is lost by now is not restored', () => {
    const { calls, deps } = fakes([{ moons: 0 }, { moons: 0 }], (index) => index === 1)
    new PlanetResume(view({ planet: { index: 1, moon: null } }), deps).restore(7, frame)
    expect(calls).toEqual([])
  })

  test('a planet index the system no longer has is not restored', () => {
    const { calls, deps } = fakes([{ moons: 0 }])
    new PlanetResume(view({ planet: { index: 4, moon: null } }), deps).restore(7, frame)
    expect(calls).toEqual([])
  })

  test('a moon index the planet no longer has is not restored', () => {
    const { calls, deps } = fakes([{ moons: 1 }])
    new PlanetResume(view({ planet: { index: 0, moon: 3 } }), deps).restore(7, frame)
    expect(calls).toEqual([])
  })
})

describe('old saves and once-only restore', () => {
  test('a save written before the planet field existed restores the star only, without error', () => {
    const old = JSON.parse('{"x":1,"y":2,"zoom":8000,"speed":1,"selectedBody":7,"following":true}') as View
    const { calls, deps } = fakes([{ moons: 0 }])
    expect(() => new PlanetResume(old, deps).restore(7, frame)).not.toThrow()
    expect(calls).toEqual([])
  })

  test('no saved view restores nothing', () => {
    const { calls, deps } = fakes([{ moons: 0 }])
    new PlanetResume(null, deps).restore(7, frame)
    expect(calls).toEqual([])
  })

  test('the saved planet is used once', () => {
    const { calls, deps } = fakes([{ moons: 0 }])
    const resume = new PlanetResume(view({ planet: { index: 0, moon: null } }), deps)
    resume.restore(7, frame)
    resume.restore(7, frame)
    expect(calls.length).toBe(1)
  })

  test('nothing is written when no planet is selected or no star is', () => {
    expect(savedPlanetOf({ planet: null } as unknown as Parameters<typeof savedPlanetOf>[0], 7)).toBeUndefined()
    expect(savedPlanetOf(selectorOn(0, null), null)).toBeUndefined()
  })
})
