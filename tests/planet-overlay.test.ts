import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import {
  HABITABILITY_INTERVAL_MS,
  HabitabilityCache,
  NO_HABITABLE_WORLDS,
  OVERLAY_KEY,
  OverlayPrefs,
  summarizeSystem,
  WorldCycle,
  type StarFrame,
  type SystemSummary,
  type WorldCandidate,
} from '../src/render/planetOverlay'
import { drawPlanetMarks } from '../src/render/planetMarks'
import { starLight } from '../src/systems'
import type { PlanetSpec, SystemSpec } from '../src/systems'
import { OverlayToasts } from '../src/ui/toastPolicy'
import type { KeyValueStorage } from '../src/ui/onboarding'
import { say } from '../src/ui/messages'
import { highlightLine } from '../src/ui/hud'

const SUN_MASS = 12

function memoryStore(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get: (key) => data.get(key) ?? null,
    set: (key, value) => {
      data.set(key, value)
    },
  }
}

function planet(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'test',
    index: 0,
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: 1,
    composition: 'rocky',
    massEarth: 1,
    radiusEarth: 1,
    wet: true,
    moons: [],
    ...overrides,
  }
}

function system(planets: PlanetSpec[]): SystemSpec {
  return { designation: 'T', planets, belts: [] }
}

const light = starLight(SUN_MASS)
const HZ_CENTRE_X = (light.hzInnerX + light.hzOuterX) / 2
const COLD_X = light.hzOuterX * 4

function starFrame(stars: { id: number; x: number; y: number; mass: number }[], extra: { id: number; kind: number }[] = []): StarFrame {
  const all = [...stars.map((s) => ({ ...s, kind: Kind.Star })), ...extra.map((e) => ({ id: e.id, x: 0, y: 0, mass: 1, kind: e.kind }))]
  return {
    count: all.length,
    kind: Uint8Array.from(all.map((s) => s.kind)),
    id: Uint32Array.from(all.map((s) => s.id)),
    mass: Float32Array.from(all.map((s) => s.mass)),
    x: Float64Array.from(all.map((s) => s.x)),
    y: Float64Array.from(all.map((s) => s.y)),
  }
}

describe('habitability summary', () => {
  test('a temperate planet in the habitable zone counts as habitable', () => {
    const summary = summarizeSystem(system([planet({ x: HZ_CENTRE_X })]), SUN_MASS)
    expect(summary).toEqual({ planets: 1, habitable: 1, bestIndex: 0, worlds: [0] })
  })

  test('planets outside the zone or dry are planets-only', () => {
    const summary = summarizeSystem(system([planet({ x: COLD_X }), planet({ x: HZ_CENTRE_X, wet: false, index: 1 })]), SUN_MASS)
    expect(summary.planets).toBe(2)
    expect(summary.habitable).toBe(0)
    expect(summary.bestIndex).toBe(-1)
  })

  test('a system with no planets has no summary', () => {
    expect(summarizeSystem(system([]), SUN_MASS)).toEqual({ planets: 0, habitable: 0, bestIndex: -1 })
  })

  test('best index is the habitable planet closest to the zone centre', () => {
    const summary = summarizeSystem(
      system([
        planet({ x: HZ_CENTRE_X + 0.03, index: 0 }),
        planet({ x: HZ_CENTRE_X - 0.01, index: 1 }),
        planet({ x: COLD_X, index: 2 }),
      ]),
      SUN_MASS,
    )
    expect(summary.planets).toBe(3)
    expect(summary.habitable).toBe(2)
    expect(summary.bestIndex).toBe(1)
  })
})

describe('habitability cache', () => {
  function countingCache(): { cache: HabitabilityCache; calls: number[] } {
    const calls: number[] = []
    const cache = new HabitabilityCache((id) => {
      calls.push(id)
      return id === 1 ? { planets: 2, habitable: 1, bestIndex: 0 } : { planets: 3, habitable: 0, bestIndex: -1 }
    })
    return { cache, calls }
  }

  const frame = (): StarFrame =>
    starFrame(
      [
        { id: 1, x: 0, y: 0, mass: SUN_MASS },
        { id: 2, x: 5, y: 5, mass: SUN_MASS },
      ],
      [{ id: 9, kind: Kind.Planet }],
    )

  test('recomputes at most once per second', () => {
    const { cache, calls } = countingCache()
    expect(cache.refresh(frame(), 0)).toBe(true)
    expect(calls.length).toBe(2)
    expect(cache.refresh(frame(), HABITABILITY_INTERVAL_MS - 1)).toBe(false)
    expect(calls.length).toBe(2)
    expect(cache.refresh(frame(), HABITABILITY_INTERVAL_MS)).toBe(true)
    expect(calls.length).toBe(2)
  })

  test('a mass change recomputes only that star', () => {
    const { cache, calls } = countingCache()
    cache.refresh(frame(), 0)
    const heavier = starFrame([
      { id: 1, x: 0, y: 0, mass: SUN_MASS },
      { id: 2, x: 5, y: 5, mass: SUN_MASS * 4 },
    ])
    cache.refresh(heavier, HABITABILITY_INTERVAL_MS)
    expect(calls).toEqual([1, 2, 2])
  })

  test('even a small mass change recomputes, so the count never lags the card', () => {
    const { cache, calls } = countingCache()
    cache.refresh(frame(), 0)
    const nudged = starFrame([
      { id: 1, x: 0, y: 0, mass: SUN_MASS * 1.001 },
      { id: 2, x: 5, y: 5, mass: SUN_MASS },
    ])
    cache.refresh(nudged, HABITABILITY_INTERVAL_MS)
    expect(calls).toEqual([1, 2, 1])
  })

  test('a forced refresh recomputes inside the one-second window', () => {
    const { cache, calls } = countingCache()
    cache.refresh(frame(), 0)
    const nudged = starFrame([
      { id: 1, x: 0, y: 0, mass: SUN_MASS * 1.01 },
      { id: 2, x: 5, y: 5, mass: SUN_MASS },
    ])
    expect(cache.refresh(nudged, 10)).toBe(false)
    expect(cache.refresh(nudged, 10, true)).toBe(true)
    expect(calls).toEqual([1, 2, 1])
  })

  test('totals and per-star lookup follow the frame, and gone stars are dropped', () => {
    const { cache } = countingCache()
    cache.refresh(frame(), 0)
    expect(cache.habitableTotal).toBe(1)
    expect(cache.markedStars).toBe(1)
    expect(cache.get(1)).toEqual({ planets: 2, habitable: 1, bestIndex: 0 })
    expect(cache.get(9)).toBeUndefined()
    cache.refresh(starFrame([{ id: 2, x: 5, y: 5, mass: SUN_MASS }]), HABITABILITY_INTERVAL_MS * 2)
    expect(cache.get(1)).toBeUndefined()
    expect(cache.habitableTotal).toBe(0)
    expect(cache.markedStars).toBe(0)
  })

  test('candidates list only stars with a habitable planet', () => {
    const { cache } = countingCache()
    cache.refresh(frame(), 0)
    expect(cache.candidates(frame(), [])).toEqual([{ id: 1, x: 0, y: 0, bestIndex: 0 }])
  })
})

describe('next habitable world', () => {
  const at = (id: number, x: number): WorldCandidate => ({ id, x, y: 0, bestIndex: 0 })

  test('steps outward by distance from the camera centre, then wraps', () => {
    const cycle = new WorldCycle()
    const list = [at(3, 30), at(1, 0), at(2, 10)]
    expect(cycle.next(list, 0, 0)?.id).toBe(1)
    expect(cycle.next(list, 0, 0)?.id).toBe(2)
    expect(cycle.next(list, 0, 0)?.id).toBe(3)
    expect(cycle.next(list, 0, 0)?.id).toBe(1)
  })

  test('never repeats a star until every candidate has been visited', () => {
    const cycle = new WorldCycle()
    const list = [at(1, 0), at(2, 1), at(3, 2), at(4, 3)]
    const seen: number[] = []
    for (let k = 0; k < list.length; k++) {
      const pick = cycle.next(list, 0, 0)
      expect(pick).not.toBeNull()
      seen.push(pick?.id ?? -1)
    }
    expect(new Set(seen).size).toBe(list.length)
  })

  test('the world under the camera is skipped, so a press always moves on', () => {
    const cycle = new WorldCycle()
    const list = [at(1, 0), at(2, 10), at(3, 30)]
    expect(cycle.next(list, 0, 0, '1:0')?.id).toBe(2)
    expect(cycle.next(list, 10, 0, '2:0')?.id).toBe(3)
    expect(cycle.next(list, 30, 0, '3:0')?.id).toBe(2)
  })

  test('the only habitable world, when it is the current one, gives nothing to fly to', () => {
    const cycle = new WorldCycle()
    expect(cycle.next([at(1, 0)], 0, 0, '1:0')).toBeNull()
    expect(cycle.next([at(1, 0)], 0, 0)?.id).toBe(1)
  })

  test('every habitable world of one system is its own stop', () => {
    const cycle = new WorldCycle()
    const list: WorldCandidate[] = [
      { id: 1, x: 0, y: 0, bestIndex: 2 },
      { id: 1, x: 0, y: 0, bestIndex: 3 },
      { id: 2, x: 50, y: 0, bestIndex: 0 },
    ]
    const seen = [cycle.next(list, 0, 0, '1:2'), cycle.next(list, 0, 0, '1:3'), cycle.next(list, 50, 0, '2:0')].map((c) => (c === null ? null : `${c.id}:${c.bestIndex}`))
    expect(seen).toEqual(['1:3', '2:0', '1:2'])
  })

  test('the empty case returns nothing', () => {
    const cycle = new WorldCycle()
    expect(cycle.next([], 0, 0)).toBeNull()
    expect(NO_HABITABLE_WORLDS).toBe('No habitable worlds yet · give the universe time')
  })
})

describe('overlay toggle and first-use toast', () => {
  test('the overlay starts off and persists its state', () => {
    const store = memoryStore()
    const prefs = new OverlayPrefs(store)
    expect(prefs.enabled).toBe(false)
    expect(prefs.toggle()).toBe(true)
    expect(store.data.get(OVERLAY_KEY)).toBe('on')
    expect(new OverlayPrefs(store).enabled).toBe(true)
    expect(prefs.toggle()).toBe(false)
    expect(new OverlayPrefs(store).enabled).toBe(false)
  })

  test('the first-use toast shows once per browser', () => {
    const store = memoryStore()
    const toasts = new OverlayToasts(store)
    expect(toasts.onEnabled()).toEqual([say('overlayRings')])
    expect(new OverlayToasts(store).onEnabled()).toEqual([])
  })
})

describe('the HUD line while the highlight is on', () => {
  test('counts the marked stars, or says none yet', () => {
    expect(highlightLine(0)).toBe('Green rings · none yet')
    expect(highlightLine(1)).toBe('Green rings · 1 star')
    expect(highlightLine(1234)).toBe('Green rings · 1,234 stars')
  })
})

describe('habitable highlight', () => {
  function drawOne(summary: SystemSummary, fade: number, highlight: boolean): Set<number> {
    const star = 7
    const cache = new HabitabilityCache(() => summary)
    cache.refresh(starFrame([{ id: star, x: 0, y: 0, mass: SUN_MASS }]), 0)
    const camera = new Camera()
    camera.setView(80, 80)
    camera.zoom = 1
    const fb = new Framebuffer(80, 80)
    fb.clear(C.void)
    drawPlanetMarks(
      fb,
      { count: 1, kind: Uint8Array.from([Kind.Star]), x: Float64Array.from([0]), y: Float64Array.from([0]), radius: Float64Array.from([1]), id: Uint32Array.from([star]) },
      camera,
      cache,
      fade,
      { realTime: 0, highlight },
    )
    return new Set(fb.pixels)
  }

  test('habitable stars get a subtle green ring only when highlight is on', () => {
    expect(drawOne({ planets: 2, habitable: 1, bestIndex: 0 }, 1, true).has(C.grass)).toBe(true)
    expect(drawOne({ planets: 2, habitable: 1, bestIndex: 0 }, 1, false).has(C.grass)).toBe(true)
    expect(drawOne({ planets: 2, habitable: 0, bestIndex: -1 }, 1, true).has(C.grass)).toBe(false)
  })

  test('the highlight ring vanishes once the system view takes over', () => {
    const pixels = drawOne({ planets: 2, habitable: 1, bestIndex: 0 }, 0, true)
    expect(pixels.has(C.grass)).toBe(false)
  })
})
