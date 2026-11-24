import { describe, expect, test } from 'bun:test'
import { DEFAULT_TILT, LIGHT_Z, globeLightInto, lockedRotation } from '../src/render/globe'
import { lockFor } from '../src/render/surfaceSlot'
import { dayLength, generateClimate, generateSurface, samplePlanet, sampleClassOf } from '../src/surface'
import { rampInputsOf } from '../src/surface/climate'
import { NEUTRAL_LOOK, rampLookFor } from '../src/surface/look'
import { P0, lightOfLum, planetStateFor, type PlanetSpec } from '../src/systems'
import { planetCardLines } from '../src/ui/describePlanet'
import { LEGEND } from '../src/ui/help'

function spec(overrides: Partial<PlanetSpec>): PlanetSpec {
  return {
    name: 'test b',
    index: 0,
    x: 1,
    e: 0,
    omega: 0,
    m0: 0,
    period: P0,
    composition: 'rocky',
    massEarth: 1,
    radiusEarth: 1,
    wet: false,
    moons: [],
    ...overrides,
  }
}

const RED_DWARF = lightOfLum(Math.pow(0.3, 3.5))
const SUN = lightOfLum(1)
const HOST = 'Tevyn'

describe('the lock the globe reads is the lock the card reads', () => {
  test('lockFor on a host look agrees with planetStateFor on the same light, for many orbits and stars', () => {
    for (const lum of [0.002, 0.015, 0.2, 1, 5, 40]) {
      const light = lightOfLum(lum)
      for (let k = 0; k < 40; k++) {
        const p = spec({ x: 0.004 * Math.pow(1.17, k), e: k % 7 === 0 ? 0.3 : 0.05 })
        expect(lockFor(p, { ...NEUTRAL_LOOK, lum })).toBe(planetStateFor(p, light).lock ?? 'free')
      }
    }
    expect(lockFor(spec({ x: 0.05 }), NEUTRAL_LOOK)).toBe('free')
  })
})

describe('day length follows the lock', () => {
  const p = spec({ period: 90 })
  test('a locked world turns once per orbit, a resonant one 3 times in 2', () => {
    expect(dayLength(p, 7, 'locked')).toBe(90)
    expect(dayLength(p, 7, 'resonant')).toBe(60)
  })
  test('a free world keeps its seeded day, and the new kinds take giant-like days', () => {
    expect(dayLength(p, 7)).toBe(dayLength(p, 7, 'free'))
    expect(dayLength(spec({ composition: 'hotJupiter' }), 7)).toBeLessThan(33)
    expect(dayLength(spec({ composition: 'subNeptune' }), 7)).toBeLessThan(39)
  })
})

describe('lockedRotation', () => {
  test('puts longitude 0 of the map under the light, whichever way it falls', () => {
    for (let deg = 0; deg < 360; deg += 23) {
      const a = (deg * Math.PI) / 180
      const dir = { x: Math.cos(a), y: Math.sin(a) }
      const rot = lockedRotation(dir)
      const ll = Math.hypot(dir.x, -dir.y, LIGHT_Z)
      const u = dir.x / ll
      const v = -dir.y / ll
      const z = LIGHT_Z / ll
      const qz = v * Math.sin(DEFAULT_TILT) + z * Math.cos(DEFAULT_TILT)
      const lon = Math.atan2(qz, u) + rot
      expect(Math.abs(Math.atan2(Math.sin(lon), Math.cos(lon)))).toBeLessThan(1e-9)
    }
  })

  test('the close-up table puts the same sub-stellar point on the warm column', () => {
    const turn = 2 * Math.PI
    for (let deg = 0; deg < 360; deg += 31) {
      const a = (deg * Math.PI) / 180
      const dir = { x: Math.cos(a), y: Math.sin(a) }
      const light = globeLightInto({ x: 0, y: 0, z: 0 }, dir, DEFAULT_TILT, 0, undefined)
      const qy = light.y * Math.cos(DEFAULT_TILT) - light.z * Math.sin(DEFAULT_TILT)
      const qz = light.y * Math.sin(DEFAULT_TILT) + light.z * Math.cos(DEFAULT_TILT)
      expect(Math.abs(qy)).toBeLessThanOrEqual(1)
      const lonTurns = (Math.atan2(qz, light.x) + Math.PI) / turn
      const frac = lonTurns + lockedRotation(dir) / turn
      expect(Math.abs(frac - 0.5 - Math.round(frac - 0.5))).toBeLessThan(1e-9)
    }
  })
})

describe('the card names the lock and the reason a locked world is not habitable', () => {
  test('a locked temperate world says so, and a small one says its air freezes', () => {
    const zoneX = ((RED_DWARF.hzInnerAU + RED_DWARF.hzOuterAU) / 2) / 2.7
    const big = spec({ wet: true, massEarth: 1, x: zoneX })
    const small = spec({ wet: true, massEarth: 0.3, x: zoneX })
    const bigLines = planetCardLines(big, planetStateFor(big, RED_DWARF), HOST, RED_DWARF)
    expect(bigLines.cls).toContain('· LOCKED')
    expect(bigLines.zone).toBe('IN HABITABLE ZONE')
    const smallLines = planetCardLines(small, planetStateFor(small, RED_DWARF), HOST, RED_DWARF)
    expect(smallLines.zone).toBe('IN ZONE · AIR FREEZES ON NIGHT SIDE')
    const free = spec({ wet: true, massEarth: 1, x: ((SUN.hzInnerAU + SUN.hzOuterAU) / 2) / 2.7 })
    expect(planetCardLines(free, planetStateFor(free, SUN), HOST, SUN).cls).not.toContain('LOCKED')
  })

  test('the new classes have names', () => {
    const sub = spec({ composition: 'subNeptune', massEarth: 6, radiusEarth: 3, x: 0.3 })
    expect(planetCardLines(sub, planetStateFor(sub, SUN), HOST, SUN).cls).toContain('SUB-NEPTUNE')
    const hot = spec({ composition: 'hotJupiter', massEarth: 300, radiusEarth: 14, x: 0.02 })
    expect(planetCardLines(hot, planetStateFor(hot, SUN), HOST, SUN).cls).toBe('HOT JUPITER · LOCKED')
    const ice = spec({ wet: true, massEarth: 1, x: 2 })
    expect(planetCardLines(ice, planetStateFor(ice, SUN), HOST, SUN).cls).toBe('ICY OCEAN WORLD')
  })
})

describe('looks of the new kinds', () => {
  test('samples of each new class classify as themselves', () => {
    for (const cls of ['sub-neptune', 'hot-jupiter', 'icy-ocean'] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        expect(sampleClassOf(cls, seed)).toBe(cls)
      }
    }
  })

  test('a sub-Neptune is a hazy ice giant, a hot Jupiter a gas giant, an icy ocean world an ice sheet under a blue tint', () => {
    const sub = samplePlanet('sub-neptune', 3)
    const subSurface = generateSurface(sub, 'sub-neptune', 3)
    expect(subSurface.cls).toBe('ice-giant')
    expect(subSurface.kind).toBe('sub-neptune')
    expect(generateSurface(samplePlanet('hot-jupiter', 3), 'hot-jupiter', 3).cls).toBe('gas-giant')
    const ocean = samplePlanet('icy-ocean', 3)
    const oceanSurface = generateSurface(ocean, 'icy-ocean', 3)
    expect(oceanSurface.cls).toBe('frozen')
    const hazy = rampLookFor(rampInputsOf(subSurface, sub, 130, NEUTRAL_LOOK))
    const plain = rampLookFor({ ...rampInputsOf(subSurface, sub, 130, NEUTRAL_LOOK), hazy: false })
    expect(hazy).not.toBeNull()
    expect(plain === null || Array.from(plain.ramp).join() !== Array.from(hazy?.ramp ?? []).join()).toBe(true)
    const under = rampLookFor(rampInputsOf(oceanSurface, ocean, 150, NEUTRAL_LOOK))
    const frozen = rampLookFor({ ...rampInputsOf(oceanSurface, ocean, 150, NEUTRAL_LOOK), underIce: false })
    expect(under).not.toBeNull()
    expect(frozen === null || Array.from(frozen.ramp).join() !== Array.from(under?.ramp ?? []).join()).toBe(true)
  })

  test('a locked world is warm under its sun and cold on its night side', () => {
    const zoneX = ((RED_DWARF.hzInnerAU + RED_DWARF.hzOuterAU) / 2) / 2.7
    const p = spec({ wet: true, massEarth: 1, x: zoneX, name: 'lockt' })
    const surface = generateSurface(p, 'temperate', 11)
    const lockedLook = { ...NEUTRAL_LOOK, lum: RED_DWARF.lum }
    const locked = generateClimate(surface, p, 280, 0, 0.3, lockedLook)
    const free = generateClimate(surface, p, 280, 0, 0.3, NEUTRAL_LOOK)
    const { cols, rows } = surface
    const mid = Math.floor(rows / 2)
    const sub = locked.temp[mid * cols + Math.floor(cols / 2)]
    const anti = locked.temp[mid * cols + 1]
    expect(sub - anti).toBeGreaterThan(60)
    expect(Math.abs(free.temp[mid * cols + Math.floor(cols / 2)] - free.temp[mid * cols + 1])).toBeLessThan(40)
  })
})

describe('legend', () => {
  test('the planet row names the new kinds', () => {
    const planets = LEGEND.find((entry) => entry.name === 'Planets')
    expect(planets?.note).toContain('sub-Neptune')
    expect(planets?.note).toContain('hot Jupiter')
  })
})
