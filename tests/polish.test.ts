import { describe, expect, test } from 'bun:test'
import { PALETTE_RGB } from '../src/render/palette'
import { applyImpacts, generateClimate, generateSurface, planetSeed, samplePlanet, TERRAIN, TERRAIN_RAMP } from '../src/surface'
import { buildTerrestrial, type Recipe } from '../src/surface/generate'
import { stampCraters, type Crater, type Impact } from '../src/surface/impacts'
import { formatEffective } from '../src/ui/hud'
import { parseParams } from '../src/ui/params'
import { PortraitSurface } from '../src/ui/portrait'
import { MAX_SPEED, SpeedLag } from '../src/ui/speed'

const BARREN_SEED = 2000
const BARREN_RECIPE: Recipe = { mode: 'barren', seaLo: 0, seaHi: 0, relief: 1.1, capLat: Infinity, atmosphere: false }
const COLS = 128
const ROWS = 64

function channels(paletteIndex: number): [number, number, number] {
  return [PALETTE_RGB[paletteIndex * 3], PALETTE_RGB[paletteIndex * 3 + 1], PALETTE_RGB[paletteIndex * 3 + 2]]
}

function brightness(paletteIndex: number): number {
  const [r, g, b] = channels(paletteIndex)
  return r + g + b
}

describe('barren palette', () => {
  test('regolith and ejecta are grey-brown and mid-toned, not pale', () => {
    for (const code of [TERRAIN.regolith, TERRAIN.ejecta]) {
      for (const paletteIndex of TERRAIN_RAMP[code]) {
        const [r, g, b] = channels(paletteIndex)
        expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(40)
        expect(Math.max(r, g, b)).toBeLessThanOrEqual(150)
      }
    }
  })

  test('crater floors are never lighter than regolith, and ejecta is never darker', () => {
    const regolith = TERRAIN_RAMP[TERRAIN.regolith]
    const scar = TERRAIN_RAMP[TERRAIN.scar]
    const ejecta = TERRAIN_RAMP[TERRAIN.ejecta]
    for (let level = 0; level < regolith.length; level++) {
      expect(brightness(scar[level])).toBeLessThanOrEqual(brightness(regolith[level]))
      expect(brightness(ejecta[level])).toBeGreaterThanOrEqual(brightness(regolith[level]))
    }
  })

  test('barren worlds shade by terrain at 250 K instead of by ice biomes', () => {
    const planet = samplePlanet('barren', BARREN_SEED)
    const surface = generateSurface(planet, 'barren', BARREN_SEED)
    const climate = generateClimate(surface, planet, 250)
    expect(Array.from(climate.shade)).toEqual(Array.from(surface.terrain))
    expect(climate.iceFraction).toBe(0)
  })
})

describe('stampCraters', () => {
  const craters: Impact[] = [
    { lat: 0.3, lon: 1.0, radiusCells: 2.5, time: 0 },
    { lat: -0.7, lon: -2.0, radiusCells: 4.5, time: 0 },
    { lat: 1.3, lon: 3.0, radiusCells: 1.5, time: 0 },
    { lat: 0, lon: Math.PI - 0.05, radiusCells: 3, time: 0 },
  ]

  test('matches the height and scar output of applyImpacts for the same craters', () => {
    const base = buildTerrestrial(BARREN_RECIPE, 'barren', BARREN_SEED, COLS, ROWS)
    const reference = applyImpacts(base, craters, 0, 60)
    const height = Float32Array.from(base.height)
    const terrain = Uint8Array.from(base.terrain)
    const specs: Crater[] = craters.map(({ lat, lon, radiusCells }) => ({ lat, lon, radiusCells }))
    stampCraters(height, terrain, COLS, ROWS, specs)

    let worst = 0
    for (let i = 0; i < height.length; i++) {
      worst = Math.max(worst, Math.abs(height[i] - reference.height[i]))
      expect(terrain[i] === TERRAIN.scar).toBe(reference.terrain[i] === TERRAIN.scar)
    }
    expect(worst).toBeLessThan(1e-5)
  })

  test('lays ejecta rays over unscarred regolith around fresh craters', () => {
    const base = buildTerrestrial(BARREN_RECIPE, 'barren', BARREN_SEED, COLS, ROWS)
    const height = Float32Array.from(base.height)
    const terrain = Uint8Array.from(base.terrain)
    stampCraters(height, terrain, COLS, ROWS, [{ lat: 0.2, lon: 0.5, radiusCells: 4 }])
    expect(terrain.includes(TERRAIN.ejecta)).toBe(true)
    expect(terrain.includes(TERRAIN.scar)).toBe(true)
  })
})

describe('PortraitSurface seasons', () => {
  const starSeed = 777
  const planetIndex = 2
  const seed = planetSeed(starSeed, planetIndex)

  test('regenerates the climate only when the season bucket changes', () => {
    const planet = samplePlanet('temperate', seed)
    const slot = new PortraitSurface()
    slot.select(planet, 'temperate', starSeed, planetIndex, 288, 0, 0.3)
    const winter = slot.climateMap
    expect(winter).not.toBeNull()

    expect(slot.setSeason(0.02)).toBe(false)
    expect(slot.climateMap).toBe(winter)

    expect(slot.setSeason(0.25)).toBe(true)
    const summer = slot.climateMap
    expect(summer).not.toBe(winter)
    expect(Array.from(summer?.temp ?? []).some((value, i) => value !== (winter?.temp[i] ?? NaN))).toBe(true)

    expect(slot.setSeason(0.26)).toBe(false)
    expect(slot.climateMap).toBe(summer)
  })

  test('a changed temperature bucket keeps the current season phase', () => {
    const planet = samplePlanet('temperate', seed)
    const slot = new PortraitSurface()
    slot.select(planet, 'temperate', starSeed, planetIndex, 288, 0.25, 0.3)
    const before = slot.climateMap
    slot.select(planet, 'temperate', starSeed, planetIndex, 310, 0.25, 0.3)
    expect(slot.climateMap).not.toBe(before)
    const sameBucket = slot.climateMap
    slot.select(planet, 'temperate', starSeed, planetIndex, 310.5, 0.25, 0.3)
    expect(slot.climateMap).toBe(sameBucket)
  })
})

describe('speed and HUD labels', () => {
  test('the ?speed= param clamps to the game maximum', () => {
    expect(MAX_SPEED).toBe(64)
    expect(parseParams('?speed=99', () => 1).speed).toBe(MAX_SPEED)
    expect(parseParams('?speed=16', () => 1).speed).toBe(16)
  })

  test('EFF shows one decimal below 10x and an integer from 10x up', () => {
    expect(formatEffective(4)).toBe('4.0')
    expect(formatEffective(0.5)).toBe('0.5')
    expect(formatEffective(9.94)).toBe('9.9')
    expect(formatEffective(9.96)).toBe('10')
    expect(formatEffective(10)).toBe('10')
    expect(formatEffective(16.99)).toBe('17')
  })

  test('lag is judged on unrounded values, so a label of 17 can still lag a request of 20', () => {
    const lagging = new SpeedLag()
    lagging.update(20, 16.99, 0)
    expect(lagging.update(20, 16.99, 2000).lagging).toBe(true)

    const keeping = new SpeedLag()
    keeping.update(20, 17.01, 0)
    expect(keeping.update(20, 17.01, 5000).lagging).toBe(false)
  })
})
