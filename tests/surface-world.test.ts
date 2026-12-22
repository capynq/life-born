import { describe, expect, test } from 'bun:test'
import { drawGlobe } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import {
  generateSurface,
  moonKind,
  moonSurface,
  ringHit,
  ringSpecFor,
  RING_BACK,
  RING_FRONT,
  samplePlanet,
  TERRAIN,
  type RingSpec,
} from '../src/surface'
import { AU_PER_X, planetState, starLight, type MoonSpec, type PlanetClass, type PlanetSpec } from '../src/systems'
import { formatBenchTable, runRenderBench } from '../src/bench/renderBench'

const GAME_MASS = 12
const RING_SAMPLES = 1000

function spec(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'test',
    index: 0,
    x: 3,
    e: 0,
    omega: 0,
    m0: 0,
    period: 1,
    composition: 'rocky',
    massEarth: 1,
    radiusEarth: 1,
    wet: false,
    moons: [],
    ...overrides,
  }
}

function classOf(p: PlanetSpec, mass = GAME_MASS): PlanetClass {
  return planetState(p, mass).cls
}

describe('barren and greenhouse classification', () => {
  test('small rocky planets are barren and the boundary sits at 0.2 Earth masses', () => {
    expect(classOf(spec({ x: 3, massEarth: 0.19 }))).toBe('barren')
    expect(classOf(spec({ x: 3, massEarth: 0.21 }))).not.toBe('barren')
  })

  test('barren never overrides lava: very hot small planets stay lava', () => {
    expect(classOf(spec({ x: 0.01, massEarth: 0.1 }))).toBe('lava')
  })

  test('greenhouse needs a wet rocky planet just inside the habitable zone with enough mass', () => {
    const light = starLight(GAME_MASS)
    const hzInner = light.hzInnerAU
    const inside = (0.8 * hzInner) / AU_PER_X
    const greenhouse = planetState(spec({ x: inside, wet: true, massEarth: 1 }), GAME_MASS)
    expect(greenhouse.cls).toBe('greenhouse')
    expect(greenhouse.tempK).toBeGreaterThan(400)
    expect(classOf(spec({ x: inside, wet: true, massEarth: 0.4 }))).not.toBe('greenhouse')
    expect(classOf(spec({ x: inside, wet: false, massEarth: 1 }))).not.toBe('greenhouse')
    expect(classOf(spec({ x: (0.5 * hzInner) / AU_PER_X, wet: true, massEarth: 1 }))).not.toBe('greenhouse')
    expect(classOf(spec({ x: (1.05 * hzInner) / AU_PER_X, wet: true, massEarth: 1 }))).not.toBe('greenhouse')
  })
})

describe('rings', () => {
  function fraction(cls: PlanetClass): number {
    let hits = 0
    for (let seed = 1; seed <= RING_SAMPLES; seed++) {
      if (ringSpecFor(samplePlanet(cls, seed), cls) !== null) {
        hits++
      }
    }
    return hits / RING_SAMPLES
  }

  test('ring presence is deterministic for a planet', () => {
    for (const seed of [3, 17, 4242]) {
      const p = samplePlanet('gas-giant', seed)
      expect(ringSpecFor(p, 'gas-giant')).toEqual(ringSpecFor(p, 'gas-giant'))
    }
  })

  test('gas giants have rings about 55% of the time', () => {
    const f = fraction('gas-giant')
    expect(f).toBeGreaterThanOrEqual(0.5)
    expect(f).toBeLessThanOrEqual(0.6)
  })

  test('ice giants have rings about 35% of the time', () => {
    const f = fraction('ice-giant')
    expect(f).toBeGreaterThanOrEqual(0.3)
    expect(f).toBeLessThanOrEqual(0.4)
  })

  test('other planets have rings about 2% of the time', () => {
    const f = fraction('temperate')
    expect(f).toBeGreaterThanOrEqual(0)
    expect(f).toBeLessThanOrEqual(0.07)
  })

  test('ring occlusion: no back-ring pixel shows inside the planet disc', () => {
    const ring: RingSpec = { inner: 1.3, outer: 2.1, tilt: 1.0, gapInner: 1.6, gapOuter: 1.64, seed: 0x2f }
    const base = generateSurface(samplePlanet('gas-giant', 9), 'gas-giant', 9)
    const withRing = { ...base, rings: ring }
    const size = 256
    const cx = 128.5
    const cy = 127.25
    const R = 48
    const fbOn = new Framebuffer(size, size)
    const fbOff = new Framebuffer(size, size)
    const opts = { rotation: 0.6, lightDir: { x: -1, y: 0 } }
    drawGlobe(fbOn, fbOn.emissive, cx, cy, R, withRing, opts)
    drawGlobe(fbOff, fbOff.emissive, cx, cy, R, withRing, { ...opts, rings: false })
    let frontVisible = 0
    let backInside = 0
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const dx = px + 0.5 - cx
        const dy = py + 0.5 - cy
        if (dx * dx + dy * dy >= R * R) {
          continue
        }
        const u = dx / R
        const v = -dy / R
        const hit = ringHit(ring, u, v)
        const o = py * size + px
        const s2 = u * u + v * v
        const depth = (v / Math.cos(ring.tilt)) * Math.sin(ring.tilt)
        const behindPlanet = hit === RING_BACK || (hit === RING_FRONT && depth <= Math.sqrt(1 - s2))
        if (hit === RING_BACK) {
          backInside++
        }
        if (behindPlanet) {
          expect(fbOn.pixels[o]).toBe(fbOff.pixels[o])
        } else if (fbOn.pixels[o] !== fbOff.pixels[o]) {
          frontVisible++
        }
      }
    }
    expect(backInside).toBeGreaterThan(0)
    expect(frontVisible).toBeGreaterThan(0)
  })
})

describe('giant bands', () => {
  test('lanes drift with the winds, and game time alone does not move them', () => {
    const planet = samplePlanet('gas-giant', 9)
    const surface = generateSurface(planet, 'gas-giant', 9)
    const size = 128
    const a = new Framebuffer(size, size)
    const b = new Framebuffer(size, size)
    const opts = { rotation: 0.2, lightDir: { x: -1, y: 0 }, rings: false }
    drawGlobe(a, a.emissive, 64, 64, 48, surface, { ...opts, drift: 0.25 })
    drawGlobe(b, b.emissive, 64, 64, 48, surface, { ...opts, drift: 0.7 })
    let differing = 0
    for (let i = 0; i < a.pixels.length; i++) {
      if (a.pixels[i] !== b.pixels[i]) {
        differing++
      }
    }
    expect(differing).toBeGreaterThan(0)
    const later = new Framebuffer(size, size)
    drawGlobe(later, later.emissive, 64, 64, 48, surface, { ...opts, drift: 0.25, gameTime: 1e4 })
    expect(later.pixels).toEqual(a.pixels)
  })
})

describe('surfaces and moons', () => {
  const moon: MoonSpec = { name: 'm', xm: 0.05, e: 0, omega: 0, m0: 0, period: 1, radiusEarth: 0.3 }

  test('moon surfaces are deterministic', () => {
    for (const parent of ['gas-giant', 'temperate'] as const) {
      for (const seed of [5, 91]) {
        const first = moonSurface(moon, parent, seed)
        const second = moonSurface(moon, parent, seed)
        expect(Array.from(second.terrain)).toEqual(Array.from(first.terrain))
        expect(Array.from(second.height)).toEqual(Array.from(first.height))
      }
    }
  })

  test('moon kinds: giants host icy and volcanic moons, rocky parents host barren ones', () => {
    expect(moonKind(moon, 'temperate', 5)).toBe('barren')
    const kinds = new Set<string>()
    for (let seed = 1; seed < 200; seed++) {
      kinds.add(moonKind(moon, 'gas-giant', seed))
    }
    expect(kinds.has('volcanic')).toBe(true)
    expect(kinds.has('icy')).toBe(true)
  })

  test('volcanic moons carry sulphur terrain', () => {
    let seed = 1
    while (moonKind(moon, 'gas-giant', seed) !== 'volcanic') {
      seed++
    }
    expect(moonSurface(moon, 'gas-giant', seed).terrain.includes(TERRAIN.sulphur)).toBe(true)
  })

  test('barren worlds are cratered and greenhouse decks are banded only', () => {
    const barren = generateSurface(samplePlanet('barren', 2000), 'barren', 2000)
    expect(barren.terrain.includes(TERRAIN.scar)).toBe(true)
    const greenhouse = generateSurface(samplePlanet('greenhouse', 3000), 'greenhouse', 3000)
    for (const code of greenhouse.terrain) {
      expect(code === TERRAIN.deckDark || code === TERRAIN.deckLight).toBe(true)
    }
  })
})

describe('render bench', () => {
  test('the bench runs and reports median and p95 per row', () => {
    const rows = runRenderBench({ quick: true })
    expect(rows.length).toBeGreaterThanOrEqual(10)
    for (const row of rows) {
      expect(Number.isFinite(row.median)).toBe(true)
      expect(row.p95).toBeGreaterThanOrEqual(row.median)
    }
    expect(formatBenchTable(rows).split('\n').length).toBe(rows.length + 1)
  }, 30_000)
})
