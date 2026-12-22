import { describe, expect, test } from 'bun:test'
import { Z0 } from '../src/render/closeup'
import { closeMoonPathsPx, moonPathsPx } from '../src/render/moonLayout'
import { drawnPlanetPx } from '../src/render/planetSize'
import { moonWorldOrbit } from '../src/render/closeScene'
import { moonBoundPx, moonLayoutBlend, moonOrbitsPx, planetRadiusPx } from '../src/render/planets'
import { generateSystem, type PlanetSpec, type SystemSpec } from '../src/systems'

function crowdedPlanet(): { spec: SystemSpec; k: number; p: PlanetSpec } {
  for (let seed = 1; seed < 3000; seed++) {
    const spec = generateSystem(seed)
    for (let k = 0; k < spec.planets.length; k++) {
      const p = spec.planets[k]
      if (p.moons.length < 2) {
        continue
      }
      const base = planetRadiusPx(p.radiusEarth)
      const bound = moonBoundPx(spec, k, Z0)
      const squeezed = moonOrbitsPx(base, p, bound, [])
      const spread = closeMoonPathsPx(spec, p, [])
      if (spread.some((v, j) => Math.abs(v - squeezed[j]) > 1)) {
        return { spec, k, p }
      }
    }
  }
  throw new Error('no crowded planet with moons')
}

describe('moon layout blend across the close-up switch', () => {
  test('the blend is zero at and below half of Z0 and one at Z0 and above', () => {
    expect(moonLayoutBlend(Z0 * 0.25)).toBe(0)
    expect(moonLayoutBlend(Z0 * 0.5)).toBe(0)
    expect(moonLayoutBlend(Z0)).toBe(1)
    expect(moonLayoutBlend(Z0 * 4)).toBe(1)
    expect(moonLayoutBlend(Z0 * 0.75)).toBeGreaterThan(0)
    expect(moonLayoutBlend(Z0 * 0.75)).toBeLessThan(1)
  })

  test('the low end is exactly the system layout and Z0 is exactly the close-up layout', () => {
    const { spec, k, p } = crowdedPlanet()
    const low = Z0 * 0.5
    expect(moonPathsPx(spec, p, low, [])).toEqual(moonOrbitsPx(drawnPlanetPx(spec, p, low), p, moonBoundPx(spec, k, low), []))
    const atSeam = moonPathsPx(spec, p, Z0, [])
    atSeam.forEach((px, j) => {
      expect(px).toBeCloseTo(moonWorldOrbit(spec, k, j) * Z0, 9)
    })
  })

  test('moon orbits move by at most a pixel between adjacent zoom samples, across Z0', () => {
    const { spec, k, p } = crowdedPlanet()
    let previous: number[] | null = null
    for (let z = Z0 * 0.2; z <= Z0 * 3; z *= 1.0005) {
      const orbits = z < Z0 ? moonPathsPx(spec, p, z, []) : p.moons.map((_moon, j) => moonWorldOrbit(spec, k, j) * z)
      if (previous !== null) {
        orbits.forEach((px, j) => {
          const jump = Math.abs(px - previous![j])
          expect(jump).toBeLessThanOrEqual(1)
        })
      }
      previous = orbits
    }
  })
})
