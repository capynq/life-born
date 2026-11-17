import { describe, expect, test } from 'bun:test'
import { dayLength, generateSurface, planetSeed, samplePlanet } from '../src/surface'
import { portraitLight, portraitLightInto, portraitRotation, PortraitSurface } from '../src/ui/portrait'

const TAU = 2 * Math.PI

describe('portraitLight', () => {
  test('points from the planet toward the star (negated offset, unit length)', () => {
    const light = portraitLight({ dx: 3, dy: 0 })
    expect(light.x).toBeCloseTo(-1, 12)
    expect(light.y).toBeCloseTo(0, 12)

    const diagonal = portraitLight({ dx: 3, dy: 4 })
    expect(diagonal.x).toBeCloseTo(-0.6, 12)
    expect(diagonal.y).toBeCloseTo(-0.8, 12)
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 12)
  })

  test('falls back to a default direction when the offset is zero', () => {
    const light = portraitLight({ dx: 0, dy: 0 })
    expect(Number.isFinite(light.x)).toBe(true)
    expect(Number.isFinite(light.y)).toBe(true)
    expect(Math.hypot(light.x, light.y)).toBeCloseTo(1, 12)
  })

  test('writes into a scratch vector without allocating a new one', () => {
    const out = { x: 0, y: 0 }
    const returned = portraitLightInto(out, { dx: 0, dy: -2 })
    expect(returned).toBe(out)
    expect(out.x).toBeCloseTo(0, 12)
    expect(out.y).toBeCloseTo(1, 12)
  })

  test('the lit direction turns as the planet moves around its star', () => {
    const before = portraitLight({ dx: 2, dy: 0 })
    const after = portraitLight({ dx: 0, dy: 2 })
    expect(before.x).toBeLessThan(0)
    expect(after.y).toBeLessThan(0)
    expect(before.x).not.toBeCloseTo(after.x, 3)
  })
})

describe('portraitRotation', () => {
  test('completes one turn per day length', () => {
    const day = 37
    expect(portraitRotation(0, day)).toBeCloseTo(0, 12)
    expect(portraitRotation(day, day)).toBeCloseTo(TAU, 12)
    expect(portraitRotation(day / 4, day)).toBeCloseTo(TAU / 4, 12)
  })

  test('advances by exactly one turn per period', () => {
    const day = 91.5
    const t = 12.25
    expect(portraitRotation(t + day, day) - portraitRotation(t, day)).toBeCloseTo(TAU, 10)
  })

  test('is a pure function of game time, so a paused clock holds the angle', () => {
    const day = 50
    const paused = 123.4
    expect(portraitRotation(paused, day)).toBe(portraitRotation(paused, day))
  })
})

describe('PortraitSurface cache', () => {
  const starSeed = 777
  const planetIndex = 2
  const seed = planetSeed(starSeed, planetIndex)

  test('reuses the same surface for an unchanged planet', () => {
    const planet = samplePlanet('temperate', seed)
    const slot = new PortraitSurface()
    const first = slot.select(planet, 'temperate', starSeed, planetIndex, 288)
    const second = slot.select(planet, 'temperate', starSeed, planetIndex, 288)
    expect(second).toBe(first)
    expect(slot.current).toBe(first)
  })

  test('shares the generated surface through the surface module cache', () => {
    const planet = samplePlanet('temperate', seed)
    const a = new PortraitSurface().select(planet, 'temperate', starSeed, planetIndex, 288)
    const b = new PortraitSurface().select(planet, 'temperate', starSeed, planetIndex, 288)
    expect(b).toBe(a)
    expect(a).toBe(generateSurface(planet, 'temperate', seed))
  })

  test('regenerates when the planet changes', () => {
    const slot = new PortraitSurface()
    const first = slot.select(samplePlanet('temperate', seed), 'temperate', starSeed, planetIndex, 288)
    const other = slot.select(samplePlanet('desert', planetSeed(starSeed, 3)), 'desert', starSeed, 3, 300)
    expect(other).not.toBe(first)
  })

  test('memoises the climate per 5 K temperature bucket', () => {
    const planet = samplePlanet('temperate', seed)
    const slot = new PortraitSurface()
    slot.select(planet, 'temperate', starSeed, planetIndex, 288)
    const climate = slot.climateMap
    expect(climate).not.toBeNull()
    slot.select(planet, 'temperate', starSeed, planetIndex, 289)
    expect(slot.climateMap).toBe(climate)
    slot.select(planet, 'temperate', starSeed, planetIndex, 310)
    expect(slot.climateMap).not.toBe(climate)
  })

  test('exposes the planet day length for its seed', () => {
    const planet = samplePlanet('temperate', seed)
    const slot = new PortraitSurface()
    slot.select(planet, 'temperate', starSeed, planetIndex, 288)
    expect(slot.day).toBe(dayLength(planet, seed))
  })
})
