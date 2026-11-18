import { describe, expect, test } from 'bun:test'
import { MOON_XM_REF, generateSystem, type PlanetSpec, type SystemSpec } from '../src/systems'
import { FAMILY_FRAME_FRACTION, FAMILY_RADIUS_MIN_PX, Z0, familyZoom, moonBasePx } from '../src/render/closeup'
import { MOON_MIN_ORBIT_PX, moonBoundPx, moonOrbitsPx, moonWorldOrbitsPx, planetRadiusPx, zoomToRevealMoons } from '../src/render/planets'
import { moonWorldOrbit } from '../src/render/closeScene'

const SYSTEMS = 200
const ZOOMS = [Z0, 40, 150, 1e4]
const MOON_ORBIT_PX_PER_PLANET_PX = 8

function oldOrbitPx(planetPx: number, xm: number, boundPx: number): number {
  return Math.min(planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (xm / MOON_XM_REF), boundPx)
}

function freeOrbitPx(planetPx: number, xm: number): number {
  return planetPx * MOON_ORBIT_PX_PER_PLANET_PX * (xm / MOON_XM_REF)
}

function isClamped(planetPx: number, p: PlanetSpec, boundPx: number): boolean {
  return p.moons.some((m) => freeOrbitPx(planetPx, m.xm) > boundPx)
}

function isPinned(p: PlanetSpec, k: number, spec: SystemSpec): boolean {
  const base = planetRadiusPx(p.radiusEarth)
  const bound = moonBoundPx(spec, k, Z0)
  if (!isClamped(base, p, bound)) {
    return false
  }
  const inner = p.moons.reduce((a, m) => (m.xm < a.xm ? m : a))
  const clearPx = base * 1.5 + moonBasePx(base, inner.radiusEarth, p.radiusEarth)
  return Math.max(clearPx, MOON_MIN_ORBIT_PX) >= bound
}

describe('moon orbit compression', () => {
  test('systems that do not clamp keep the old orbits bit for bit', () => {
    let checked = 0
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0) {
          return
        }
        const base = planetRadiusPx(p.radiusEarth)
        for (const zoom of ZOOMS) {
          const bound = moonBoundPx(spec, k, zoom)
          const planetPx = zoom <= Z0 ? base : base * zoom
          if (isClamped(planetPx, p, bound)) {
            continue
          }
          const orbits = moonOrbitsPx(planetPx, p, bound, [])
          p.moons.forEach((m, j) => {
            expect(orbits[j]).toBe(oldOrbitPx(planetPx, m.xm, bound))
            checked++
          })
        }
      })
    }
    expect(checked).toBeGreaterThan(0)
  })

  test('clamped systems keep strictly increasing radii with xm inside the bound, unless the clearance floor pins them to the bound', () => {
    let clamped = 0
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0) {
          return
        }
        const base = planetRadiusPx(p.radiusEarth)
        const bound = moonBoundPx(spec, k, 150)
        if (!isClamped(base, p, bound)) {
          return
        }
        clamped++
        const orbits = moonOrbitsPx(base, p, bound, [])
        const order = p.moons.map((_m, j) => j).sort((a, b) => p.moons[a].xm - p.moons[b].xm)
        const inner = order[0]
        const clearPx = base * 1.5 + moonBasePx(base, p.moons[inner].radiusEarth, p.radiusEarth)
        const floorPx = Math.min(Math.max(clearPx, MOON_MIN_ORBIT_PX), bound)
        expect(orbits[inner]).toBeGreaterThanOrEqual(floorPx - 1e-9)
        expect(orbits[inner]).toBeLessThanOrEqual(bound)
        const pinned = floorPx >= bound
        for (let n = 0; n < order.length; n++) {
          const j = order[n]
          expect(orbits[j]).toBeLessThanOrEqual(bound + 1e-9)
          expect(Number.isFinite(orbits[j])).toBe(true)
          if (pinned) {
            expect(orbits[j]).toBe(bound)
          } else if (n > 0) {
            const prev = order[n - 1]
            if (p.moons[prev].xm === p.moons[j].xm) {
              expect(orbits[j]).toBe(orbits[prev])
            } else {
              expect(orbits[j]).toBeGreaterThan(orbits[prev])
            }
          }
        }
      })
    }
    expect(clamped).toBeGreaterThan(0)
  })

  test('the reveal zoom keeps the innermost moon visible', () => {
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0) {
          return
        }
        const zoom = zoomToRevealMoons(spec, k)
        const orbits = moonOrbitsPx(planetRadiusPx(p.radiusEarth), p, moonBoundPx(spec, k, zoom), [])
        expect(Math.min(...orbits)).toBeGreaterThanOrEqual(MOON_MIN_ORBIT_PX - 1e-9)
      })
    }
  })

  test('unpinned planets keep the system layout as their world layout', () => {
    let checked = 0
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0 || isPinned(p, k, spec)) {
          return
        }
        const base = planetRadiusPx(p.radiusEarth)
        const bound = moonBoundPx(spec, k, Z0)
        const orbits = moonOrbitsPx(base, p, bound, [])
        const world = moonWorldOrbitsPx(base, p, bound, [])
        p.moons.forEach((_m, j) => {
          expect(world[j]).toBe(orbits[j])
          expect(moonWorldOrbit(spec, k, j)).toBe(orbits[j] / Z0)
          checked++
        })
      })
    }
    expect(checked).toBeGreaterThan(0)
  })

  test('pinned planets lay their moons out distinct, outward from the clearance radius', () => {
    let pinnedCount = 0
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0 || !isPinned(p, k, spec)) {
          return
        }
        pinnedCount++
        const base = planetRadiusPx(p.radiusEarth)
        const bound = moonBoundPx(spec, k, Z0)
        const radii = moonWorldOrbitsPx(base, p, bound, [])
        const diam = Math.max(...p.moons.map((m) => 2 * moonBasePx(base, m.radiusEarth, p.radiusEarth)))
        const order = p.moons.map((_m, j) => j).sort((a, b) => p.moons[a].xm - p.moons[b].xm || a - b)
        const inner = order[0]
        const clearPx = base * 1.5 + moonBasePx(base, p.moons[inner].radiusEarth, p.radiusEarth)
        expect(radii[inner]).toBeGreaterThanOrEqual(clearPx - 1e-9)
        for (let n = 1; n < order.length; n++) {
          const gap = radii[order[n]] - radii[order[n - 1]]
          expect(gap).toBeGreaterThanOrEqual(2.5 * diam - 1e-9)
        }
      })
    }
    expect(pinnedCount).toBeGreaterThan(0)
  })

  test('the close scene world orbit of a pinned planet follows the distinct layout, scaled by zoom', () => {
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0 || !isPinned(p, k, spec)) {
          return
        }
        const base = planetRadiusPx(p.radiusEarth)
        const world = moonWorldOrbitsPx(base, p, moonBoundPx(spec, k, Z0), [])
        p.moons.forEach((_m, j) => {
          expect(moonWorldOrbit(spec, k, j)).toBe(world[j] / Z0)
        })
      })
    }
  })

  test('family framing fits the outermost moon of the world layout', () => {
    const artW = 1000
    const artH = 800
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = generateSystem(id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0) {
          return
        }
        const base = planetRadiusPx(p.radiusEarth)
        const outer = Math.max(...p.moons.map((_m, j) => moonWorldOrbit(spec, k, j)))
        const zoom = familyZoom(base, outer, artW, artH)
        const minZoom = (FAMILY_RADIUS_MIN_PX * Z0) / base
        expect(zoom === minZoom || outer * zoom <= FAMILY_FRAME_FRACTION * Math.min(artW, artH) + 1e-9).toBe(true)
      })
    }
  })
})
