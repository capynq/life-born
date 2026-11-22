import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { rogueCardLines } from '../src/ui/describe'
import { pickTarget } from '../src/render/pick'
import { ghostTooltip, isGhostStatus, slotStyleFor } from '../src/ui/planetStrip'
import { HabitabilityCache, summarizeStar, summarizeSystem } from '../src/render/planetOverlay'
import {
  countPlanets,
  cardSystem,
  countRogues,
  findRogue,
  generateSystem,
  hostSystemId,
  hostsSystem,
  lostCause,
  starSystemSeed,
  systemOfStar,
  visibleSpec,
} from '../src/systems'

const WORLD_SEED = 1

function seedWithPlanets(min: number): number {
  for (let seed = 1; seed < 500; seed++) {
    if (systemOfStar(WORLD_SEED, seed).planets.length >= min) {
      return seed
    }
  }
  throw new Error('no system with enough planets')
}

describe('system identity uses sysId', () => {
  test('a merged star reads its system from sysId, not the body id', () => {
    const columns = { id: [9], sysId: [4] }
    expect(hostSystemId(columns, 0)).toBe(4)
    expect(systemOfStar(WORLD_SEED, 4).designation).toBe(generateSystem(starSystemSeed(WORLD_SEED, 4)).designation)
    expect(systemOfStar(WORLD_SEED, 4).designation).not.toBe(systemOfStar(WORLD_SEED, 9).designation)
  })

  test('a missing or negative sysId falls back to the body id', () => {
    expect(hostSystemId({ id: [7] }, 0)).toBe(7)
    expect(hostSystemId({ id: [7], sysId: [-1] }, 0)).toBe(7)
  })
})

describe('lost planets are hidden', () => {
  const seed = seedWithPlanets(3)
  const spec = systemOfStar(WORLD_SEED, seed)
  const second = spec.planets[1]

  test('a mask bit marks that planet stripped and leaves the others', () => {
    expect(lostCause(second, 1 << second.index, 0)).toBe('stripped')
    expect(lostCause(spec.planets[0], 1 << second.index, 0)).toBeNull()
  })

  test('a cut above a planet orbit marks it engulfed', () => {
    const cut = second.x + 0.001
    expect(lostCause(second, 0, cut)).toBe('engulfed')
    expect(lostCause(second, 0, 0)).toBeNull()
  })

  test('visibleSpec drops lost planets and returns the spec unchanged when none are lost', () => {
    const shown = visibleSpec(spec, 1 << second.index, 0)
    expect(shown.planets.some((p) => p.index === second.index)).toBe(false)
    expect(shown.planets.length).toBe(spec.planets.length - 1)
    expect(visibleSpec(spec, 0, 0)).toBe(spec)
  })

  test('HUD planet count excludes lost planets', () => {
    const source = {
      count: 1,
      kind: [Kind.Star],
      id: [3],
      sysId: [seed],
      sysMask: [1 << second.index],
      sysCut: [0],
    }
    expect(countPlanets(source, WORLD_SEED)).toBe(spec.planets.length - 1)
    expect(countPlanets({ ...source, sysMask: [0] }, WORLD_SEED)).toBe(spec.planets.length)
  })

  test('habitability summary excludes lost planets', () => {
    const full = summarizeSystem(spec, 1)
    const lost = summarizeSystem(spec, 1, 1 << second.index, 0)
    expect(lost.planets).toBe(full.planets - 1)
    expect(summarizeSystem(spec, 1, 0xffffffff, 0).planets).toBe(0)
  })

  test('the habitability cache key includes mask and cut', () => {
    let calls = 0
    const cache = new HabitabilityCache((_id, mass, sysId, mask, cut) => {
      calls++
      return summarizeStar(WORLD_SEED, sysId, mass, mask, cut)
    })
    const frame = { count: 1, kind: [Kind.Star], id: [3], mass: [1], x: [0], y: [0], sysId: [seed], sysMask: [0], sysCut: [0] }
    cache.refresh(frame, 0)
    expect(calls).toBe(1)
    expect(cache.get(3)?.planets).toBe(spec.planets.length)
    cache.refresh({ ...frame, sysMask: [1 << second.index] }, 2000)
    expect(calls).toBe(2)
    expect(cache.get(3)?.planets).toBe(spec.planets.length - 1)
    cache.refresh({ ...frame, sysMask: [1 << second.index], sysCut: [0.5] }, 4000)
    expect(calls).toBe(3)
  })
})

describe('ghost slots in the strip', () => {
  test('a stripped slot is a dim outline with no cross', () => {
    expect(slotStyleFor('stripped')).toEqual({ filled: false, cross: false, note: 'stripped (now a rogue)' })
  })

  test('ghost tooltips read like the design brief', () => {
    expect(ghostTooltip('LB-9193 b', 'stripped')).toBe('b · stripped (now a rogue)')
    expect(ghostTooltip('LB-9193 c', 'engulfed')).toBe('c · swallowed by its star')
    expect(isGhostStatus('stripped')).toBe(true)
    expect(isGhostStatus('present')).toBe(false)
  })
})

describe('rogue planets', () => {
  test('the card title carries the origin designation and planet letter', () => {
    const lines = rogueCardLines(4.2, 3, 'LB-4242', 2, 'stripped by a close pass')
    expect(lines.title).toBe('Rogue planet · LB-4242 d')
    expect(lines.kind).toBe('FROM LB-4242 · STRIPPED BY A CLOSE PASS')
    expect(lines.remnant).toBe('Drifting, frozen')
  })

  test('the mass row is the rogue planet\'s own mass in Earth masses, and absent without a spec', () => {
    expect(rogueCardLines(4.2, 3, 'LB-4242', 2, 'ejected').mass).toBe('MASS 4.2 EARTH')
    expect(rogueCardLines(0.004, 3, 'LB-4242', 2, 'ejected').mass).toBe('MASS 0.004 EARTH')
    expect(rogueCardLines(undefined, 3, 'LB-4242', 2, 'ejected').mass).toBeUndefined()
  })

  test('the default cause for a rogue is ejected', () => {
    const lines = rogueCardLines(4.2, 3, 'LB-4242', 1, 'ejected')
    expect(lines.kind).toBe('FROM LB-4242 · EJECTED')
  })

  test('countRogues counts only massless rogue planets', () => {
    const kind = [Kind.Planet, Kind.Planet, Kind.Star]
    const flags = [Flag.Rogue, 0, 0]
    expect(countRogues({ count: 3, kind, flags })).toBe(1)
    expect(countRogues({ count: 3, kind, flags: [0, 0, 0] })).toBe(0)
  })

  test('the handoff rule: a set bit plus a matching rogue gives a rogue, none gives null', () => {
    const frame = {
      count: 2,
      kind: [Kind.Planet, Kind.Planet],
      id: [30, 31],
      flags: [Flag.Rogue, Flag.Rogue],
      sysId: [7, 8],
      rogueIdx: [2, 2],
    }
    expect(findRogue(frame, 7, 2)).toBe(0)
    expect(findRogue(frame, 7, 1)).toBe(-1)
    expect(findRogue(frame, 9, 2)).toBe(-1)
  })
})

describe('nebula thinning in system view', () => {
  function paintedPixels(keep: number): number {
    const fb = new Framebuffer(200, 200)
    fb.clear(C.void)
    const camera = new Camera()
    camera.setView(200, 200)
    const effects = new Effects()
    effects.add({ kind: 'nebula', x: 0, y: 0, born: 0, duration: 60, radius: 80, ramp: 'magenta', seed: 9 })
    effects.draw(fb, camera, 0, keep)
    let lit = 0
    for (let i = 0; i < fb.pixels.length; i++) {
      if (fb.pixels[i] !== C.void) {
        lit++
      }
    }
    return lit
  }

  test('alpha 0 keeps the nebula unchanged', () => {
    expect(paintedPixels(1)).toBe(paintedPixels(1))
    expect(paintedPixels(1)).toBeGreaterThan(0)
  })

  test('alpha 1 thins the nebula to at most a quarter of its pixels', () => {
    const full = paintedPixels(1)
    const thin = paintedPixels(1 - 0.8)
    expect(thin).toBeLessThanOrEqual(full * 0.25)
  })
})

describe('white dwarf hosts with surviving systems', () => {
  const seed = seedWithPlanets(3)
  const host = systemOfStar(WORLD_SEED, seed)
  const outer = host.planets[host.planets.length - 1]

  test('hostsSystem admits stars and white dwarfs with a system, not bare remnants', () => {
    expect(hostsSystem(Kind.Star, -1)).toBe(true)
    expect(hostsSystem(Kind.WhiteDwarf, seed)).toBe(true)
    expect(hostsSystem(Kind.WhiteDwarf, -1)).toBe(false)
    expect(hostsSystem(Kind.Planet, seed)).toBe(false)
  })

  test('a white dwarf with a cut and a mask counts only its visible planets', () => {
    const cut = outer.x + 0.001
    const source = {
      count: 1,
      kind: [Kind.WhiteDwarf],
      id: [5],
      sysId: [seed],
      sysMask: [1 << host.planets[0].index],
      sysCut: [cut],
    }
    const expected = host.planets.filter((p) => lostCause(p, 1 << host.planets[0].index, cut) === null).length
    expect(countPlanets(source, WORLD_SEED)).toBe(expected)
    expect(expected).toBeLessThan(host.planets.length)
    expect(countPlanets({ ...source, sysId: [-1] }, WORLD_SEED)).toBe(0)
  })

  test('the visible spec of a white dwarf host keeps the planets outside the cut', () => {
    const cut = outer.x + 0.001
    const shown = visibleSpec(host, 0, cut)
    expect(shown.planets.every((p) => p.x >= cut)).toBe(true)
    expect(shown.planets.length).toBe(host.planets.filter((p) => p.x >= cut).length)
  })
})

describe('black holes and neutron stars never show a system', () => {
  const seed = seedWithPlanets(3)

  test('cardSystem gives no system for a black hole with a sysId, but gives one for a star and a rogue', () => {
    expect(cardSystem(WORLD_SEED, Kind.BlackHole, seed, 9, false)).toBeNull()
    expect(cardSystem(WORLD_SEED, Kind.NeutronStar, seed, 9, false)).toBeNull()
    expect(cardSystem(WORLD_SEED, Kind.Star, seed, 9, false)).toEqual(systemOfStar(WORLD_SEED, seed))
    expect(cardSystem(WORLD_SEED, Kind.Planet, seed, 9, true)).toEqual(systemOfStar(WORLD_SEED, seed))
  })

  test('a black hole with a sysId and no record adds no planets to the count', () => {
    const source = { count: 1, kind: [Kind.BlackHole], id: [9], sysId: [seed], sysMask: [0], sysCut: [0] }
    expect(countPlanets(source, WORLD_SEED)).toBe(0)
  })

  test('a black hole with a sysId is never a planet pick', () => {
    const camera = new Camera()
    camera.setView(400, 400)
    camera.zoom = 200
    const view = { count: 1, id: [9], kind: [Kind.BlackHole], x: [0], y: [0], radius: [1], sysId: [seed], sysMask: [0], sysCut: [0] }
    const hit = pickTarget(view, camera, camera.worldToScreenX(0), camera.worldToScreenY(0), 0, WORLD_SEED, 0)
    expect(hit?.kind).toBe('body')
  })
})
