import { describe, expect, test } from 'bun:test'
import { heirOf, type Focus } from '../src/app/focus'
import { Markers } from '../src/app/markers'
import { NextWorld } from '../src/app/nextWorld'
import { PairBook, type OwnView } from '../src/app/pairBook'
import { systemZoomAt } from '../src/app/pairFraming'
import { PairSteps } from '../src/app/pairSteps'
import { PlanetResume } from '../src/app/planetResume'
import { starBody } from '../src/app/selectionControl'
import { StarHeirs } from '../src/app/starHeirs'
import { sunName } from '../src/app/sunName'
import { WorldLookup } from '../src/app/worldLookup'
import type { SimEvent } from '../src/engine/events'
import { AttachCarry, Camera } from '../src/render/camera'
import { Z0 } from '../src/render/closeup'
import { drawnSunInto, partedShare, sunsParted } from '../src/render/pairPlace'
import { PAIR_FRAME_MOST } from '../src/render/pairPlace.constants'
import { pickTarget, type PickView } from '../src/render/pick'
import { Kind } from '../src/sim/bodies'
import { regimeOf, type Regime } from '../src/systems/binary'
import { pairDisplayOf } from '../src/systems/pairDisplay'
import { systemOfStar } from '../src/systems'

const SEED = 3
const [W, H] = [400, 260]
const SEPS: Record<Regime, number> = { close: 0.08, mid: 6, wide: 120 }

function idOf(regime: Regime): number {
  for (let id = 10; ; id++) {
    if (regimeOf(SEED, id) === regime) {
      return id
    }
  }
}

function viewOf(id: number, sep: number): OwnView {
  const one = (v: number): Float64Array => Float64Array.of(v)
  return { count: 1, kind: Uint8Array.of(Kind.Star), x: one(0), y: one(0), radius: one(0.5), mass: one(20), id: Int32Array.of(id), flags: new Uint8Array(1), age: one(100), life: one(0.3), pairStage: Uint8Array.of(1), pairMassA: one(14), pairMassB: one(6), pairSep: one(sep) }
}

function scene(regime: Regime, zoom: number) {
  const id = idOf(regime)
  const camera = new Camera()
  camera.setView(W, H)
  camera.place(0, 0, zoom)
  const view = viewOf(id, SEPS[regime])
  const book = new PairBook()
  book.step(view, camera, { seed: SEED, t: 5, wall: 1 / 60, still: false, chosen: -1 })
  const now = book.of(id)
  if (now === undefined) {
    throw new Error('no pair')
  }
  const at = (sun: 0 | 1) => {
    const p = drawnSunInto({ x: 0, y: 0 }, now, view, 0, zoom, sun)
    return { x: camera.worldToScreenX(p.x), y: camera.worldToScreenY(p.y) }
  }
  return { id, camera, view, now, at }
}

describe('either star of a pair is pointed at', () => {
  for (const regime of ['close', 'mid', 'wide'] as const) {
    test(`a click on a star of a ${regime} pair is on that star`, () => {
      const zoom = regime === 'close' ? 250 : 60
      const { camera, view, now, at } = scene(regime, zoom)
      expect(sunsParted(now, view, 0, zoom)).toBe(true)
      for (const sun of [0, 1] as const) {
        const { x, y } = at(sun)
        expect(pickTarget(view as PickView, camera, x, y, 5, SEED)).toEqual({ kind: 'body', index: 0, sun })
      }
    })
  }

  test('on the map, where the two are one dot, it is on the pair', () => {
    const { camera, view, now } = scene('close', 5)
    expect(sunsParted(now, view, 0, 5)).toBe(false)
    expect(pickTarget(view as PickView, camera, W / 2, H / 2, 5, SEED)).toEqual({ kind: 'body', index: 0 })
  })

  test('the marker stands round the star chosen, and round both of a pair chosen as a whole', () => {
    const { camera, view, now } = scene('wide', 60)
    const markers = new Markers({ camera, seed: SEED } as never)
    const [a, b] = ([0, 1] as const).map((sun) => drawnSunInto({ x: 0, y: 0 }, now, view, 0, 60, sun))
    expect(markers.bodyMarker(view, 0, 1)).toMatchObject(b)
    expect(markers.bodyMarker(view, 0, 1).twin).toBeUndefined()
    const both = markers.bodyMarker(view, 0)
    expect(both).toMatchObject(a)
    expect(both.twin).toMatchObject(b)
  })
})

describe('how near a pair is framed', () => {
  const lookupOf = (regime: Regime, id: number) => ({
    pairOf: () => pairDisplayOf(SEED, id, 1, 14, 6, SEPS[regime]),
    systemAround: () => systemOfStar(SEED, id),
  })

  test('both stars fit, and the stop is short of the close-up', () => {
    for (const regime of ['close', 'mid', 'wide'] as const) {
      const { id, camera } = scene(regime, 60)
      camera.maxZoom = Z0
      const zoom = systemZoomAt(camera, lookupOf(regime, id), id)
      expect(zoom).toBeLessThanOrEqual(PAIR_FRAME_MOST)
      const near = scene(regime, zoom)
      for (const sun of [0, 1] as const) {
        const p = near.at(sun)
        expect(p.x > 0 && p.x < W && p.y > 0 && p.y < H).toBe(true)
      }
    }
  })

  test('B and the pair share a stop', () => {
    const { id, camera } = scene('wide', 60)
    camera.maxZoom = Z0
    const lookup = lookupOf('wide', id)
    expect(systemZoomAt(camera, lookup, id, 1)).toBe(systemZoomAt(camera, lookup, id))
  })
})

describe('the way in and out of a pair', () => {
  function steps(zoom: number, sun: 0 | 1 | null) {
    const { id, camera } = scene('wide', zoom)
    camera.maxZoom = Z0
    const calls: string[] = []
    const selector = { sunChosen: sun !== null, self: false, choosePair: () => calls.push('pair') }
    const lookup = { pairOf: () => pairDisplayOf(SEED, id, 1, 14, 6, SEPS.wide), systemAround: () => ({ ...systemOfStar(SEED, id), planets: [] }) }
    const pairs = new PairSteps({ camera, lookup: lookup as never, selection: { following: true } as never, selector: selector as never, flight: { busy: () => false, flyToSelection: () => calls.push('fly') } as never, frame: (b) => calls.push(`frame:${b.sun}`) })
    return { id, calls, pairs }
  }

  test('Enter goes to the pair, then to the star that shines, or straight to the star chosen', () => {
    const far = steps(2, null)
    expect(far.pairs.into({ starId: far.id, planetIndex: null, moonIndex: null })).toBe(false)
    const framed = steps(PAIR_FRAME_MOST, null)
    expect(framed.pairs.into({ starId: framed.id, planetIndex: null, moonIndex: null })).toBe(true)
    expect(framed.calls).toEqual(['frame:0'])
    const b = steps(2, 1)
    expect(b.pairs.into({ starId: b.id, planetIndex: null, moonIndex: null, sun: 1 })).toBe(true)
    expect(b.calls).toEqual(['frame:1'])
  })

  test('Esc goes from a star to its pair, and from the pair no further by this step', () => {
    const star = steps(PAIR_FRAME_MOST, 1)
    expect(star.pairs.out()).toBe(true)
    expect(star.calls).toEqual(['pair', 'fly'])
    const pair = steps(PAIR_FRAME_MOST, null)
    expect(pair.pairs.out()).toBe(false)
    expect(pair.calls).toEqual([])
  })
})

describe('N round a pair', () => {
  function press(sun: 0 | 1 | null, zoom: number, planet: object | null = null) {
    const { id, camera } = scene('wide', zoom)
    camera.maxZoom = Z0
    const calls: string[] = []
    const next = new NextWorld({
      client: { latest: { epoch: 'cosmos', count: 0, id: [], kind: [] } },
      camera,
      lookup: { pairOf: () => pairDisplayOf(SEED, id, 1, 14, 6, SEPS.wide), systemAround: () => systemOfStar(SEED, id) },
      selector: { sun, sunChosen: sun !== null, planet, bodyOfSelection: () => null, snapshot: () => ({ star: id, planet: null, following: true, galaxy: null }), selectStar: (star: number, s: number) => calls.push(`${star === id}:${s}`) },
      closeUp: { travelTo: () => false },
      cam: { back: { rememberOnce: () => {} }, flyToSelection: () => calls.push('fly') },
      toasts: { hint: () => calls.push('worlds') },
      habitability: { refresh: () => {}, worlds: () => [] },
      now: () => 0,
    } as never)
    next.go()
    return calls
  }

  test('A, then B, then the worlds', () => {
    expect(press(null, PAIR_FRAME_MOST)).toEqual(['true:0', 'fly'])
    expect(press(0, PAIR_FRAME_MOST)).toEqual(['true:1', 'fly'])
    expect(press(1, PAIR_FRAME_MOST)).toEqual(['worlds'])
  })

  test('from the map, or from one of its worlds, straight on to the worlds', () => {
    expect(press(null, 2)).toEqual(['worlds'])
    expect(press(null, PAIR_FRAME_MOST, {})).toEqual(['worlds'])
  })
})

describe('when a star of the chosen pair dies', () => {
  function heirs(sun: 0 | 1 | null, ids: number[], chosen = 7) {
    const calls: string[] = []
    const h = new StarHeirs({
      intake: { pairs: { passing: null } },
      client: { latest: { id: Int32Array.from(ids), age: new Float64Array(ids.length), time: 0, count: ids.length } as never },
      selector: { sun, planet: null, snapshot: () => ({ star: chosen, planet: null, following: true, galaxy: null }), passTo: (id: number) => calls.push(`to ${id}`), dropSun: () => calls.push('drop') } as never,
      cam: { passFocus: (id: number, s: number | null, to: number) => calls.push(`focus ${id}:${s}>${to}`) } as never,
      closeUp: { passGoal: () => {}, easeToCap: (over = false) => calls.push(over ? 'fly' : 'cap') } as never,
    })
    return { calls, h }
  }
  const died = (remnantId: number, which: 0 | 1 = 0) => ({ type: 'starDied', time: 0, id: 7, which, remnantId, x: 0, y: 0 }) as unknown as SimEvent
  const broken = (lost: 0 | 1 = 0) => ({ type: 'pairBroken', time: 0, id: 7, lost }) as unknown as SimEvent

  test('the choice goes to what the star left', () => {
    const { calls, h } = heirs(0, [7, 90])
    h.note(died(90))
    h.note(broken())
    expect(calls).toEqual(['to 90', 'focus 7:0>90', 'cap'])
  })

  test('to the star that lives on where nothing is left, and the view goes over to it', () => {
    const { calls, h } = heirs(0, [7])
    h.note(broken())
    expect(calls).toEqual(['drop', 'focus 7:null>7', 'fly'])
  })

  test('and stays on the star that lives on when that was the one chosen', () => {
    const { calls, h } = heirs(1, [7, 90])
    h.note(died(90))
    h.note(broken())
    expect(calls).toEqual(['drop', 'focus 7:1>7', 'cap'])
  })

  test('another pair, or a dwarf that stays in its pair, moves nothing', () => {
    const other = heirs(0, [7, 90], 8)
    other.h.note(died(90))
    other.h.note(broken())
    const dwarf = heirs(0, [7])
    dwarf.h.note(died(7))
    expect([...other.calls, ...dwarf.calls]).toEqual([])
  })

  test('a held star handed on under its new name does not move the view', () => {
    const camera = new Camera()
    camera.setView(W, H)
    camera.place(10, 20, 300)
    const carry = new AttachCarry()
    carry.mark('s7:0', { x: 10, y: 20 })
    carry.rename('s7:0', 's90')
    const f: Focus = { kind: 'star', id: 7, sun: 0 }
    expect(heirOf(f, 7, 90)).toEqual({ kind: 'star', id: 90 })
    expect(heirOf({ kind: 'star', id: 8 }, 7, 90)).toEqual({ kind: 'star', id: 8 })
    carry.carry(camera, 's90', { x: 10.5, y: 20 }, 0)
    expect(camera.x).toBeCloseTo(10.5, 6)
  })
})

test('the stars of a pair have the letters astronomers give them', () => {
  expect([sunName('Kepler', 0), sunName('Kepler', 1)]).toEqual(['Kepler A', 'Kepler B'])
})

test('at Z0 the stars stand at their true distance', () => {
  const { view } = scene('wide', Z0)
  expect(partedShare(view, 0, Z0)).toBe(1)
})

describe('a view taken up again from a save', () => {
  const lookupOf = (id: number, view: OwnView) =>
    new WorldLookup({ seed: SEED, client: { latest: view }, naming: { hostSpecOf: () => systemOfStar(SEED, id) }, names: {}, galaxies: {}, rogueCauses: {} } as never)

  test('a star of a pair is where the page will draw it, read from a frame as the sim sent it', () => {
    for (const regime of ['close', 'mid', 'wide'] as const) {
      const { id, view } = scene(regime, Z0)
      const raw = viewOf(id, SEPS[regime])
      const lookup = lookupOf(id, raw)
      for (const sun of [0, 1] as const) {
        const [then, now] = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
        expect(lookup.focusWorld(starBody(id, sun), raw, 5, then, 6000)).toBe(true)
        expect(lookup.focusWorld(starBody(id, sun), view, 5, now, 6000)).toBe(true)
        expect(Math.hypot(then.x - now.x, then.y - now.y) * 6000).toBeLessThan(0.5)
      }
    }
  })

  test('the close-up of a pair comes back on the star that shines, placed where it is', () => {
    const { id } = scene('wide', Z0)
    const raw = { ...viewOf(id, SEPS.wide), pairStage: Uint8Array.of(3) }
    const lookup = lookupOf(id, raw as OwnView)
    const calls: { body: unknown; at: { x: number; y: number } | null }[] = []
    const saved = { x: 0, y: 0, zoom: 6000, speed: 1, selectedBody: id, following: true, self: true }
    new PlanetResume(saved as never, { closeUp: { resumeAt: (body: unknown, _z: number, _l: boolean, at: { x: number; y: number } | null) => calls.push({ body, at }) }, lookup, lost: () => false } as never).restore(id, { ...raw, epochTime: 5, period: 0 } as never)
    const b = { x: 0, y: 0 }
    lookup.focusWorld(starBody(id, 1), raw as OwnView, 5, b, 6000)
    expect(calls).toEqual([{ body: starBody(id), at: b }])
  })

  test('the close-up of a planet of a pair comes back on that planet, where the page will draw it', () => {
    for (const regime of ['mid', 'wide'] as const) {
      const { id, view } = scene(regime, Z0)
      const raw = viewOf(id, SEPS[regime])
      const lookup = lookupOf(id, raw)
      const planet = systemOfStar(SEED, id).planets[0].index
      const calls: { at: { x: number; y: number } | null }[] = []
      const saved = { x: 0, y: 0, zoom: 6000, speed: 1, selectedBody: id, following: true, planet: { index: planet, moon: null } }
      new PlanetResume(saved as never, { closeUp: { resumeAt: (_body: unknown, _z: number, _l: boolean, at: { x: number; y: number } | null) => calls.push({ at }) }, lookup, lost: () => false } as never).restore(id, { ...raw, epochTime: 5, period: 0 } as never)
      const drawn = { x: 0, y: 0 }
      expect(lookup.focusWorld({ starId: id, planetIndex: planet, moonIndex: null }, view, 5, drawn, 6000)).toBe(true)
      expect(calls.length).toBe(1)
      expect(Math.hypot((calls[0].at?.x ?? NaN) - drawn.x, (calls[0].at?.y ?? NaN) - drawn.y) * 6000).toBeLessThan(0.5)
    }
  })
})
