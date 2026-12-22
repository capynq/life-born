import { describe, expect, test } from 'bun:test'
import { MOON_XM_REF, generateSystem, orbitGapWorld, planetStateFor, starLight, systemOfStar, type PlanetSpec, type SystemSpec } from '../src/systems'
import { ringSpecFor } from '../src/surface/rings'
import { FAMILY_FRAME_FRACTION, FAMILY_RADIUS_MIN_PX, Z0, familyZoom, moonBasePx } from '../src/render/closeup'
import { MOON_MIN_ORBIT_PX, moonBoundPx, moonOrbitsPx, moonWorldOrbitsPx, planetRadiusPx, moonVisible } from '../src/render/planets'
import { drawnPlanetPx } from '../src/render/planetSize'
import { closeMoonPathsPx, moonPathsPx } from '../src/render/moonLayout'
import { zoomToRevealMoons } from '../src/render/moonReveal'
import { moonWorldOrbit } from '../src/render/closeScene'

const SYSTEMS = 200
const OVERTAKEN_MOONS = 4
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

/* The inner moon's least path: by the planet's own size, and clear of the disc as drawn. */
function clearPxOf(p: PlanetSpec, drawnPx: number, moonRadiusEarth: number): number {
  const own = planetRadiusPx(p.radiusEarth)
  return Math.max(own * 1.5, drawnPx + 1) + moonBasePx(own, moonRadiusEarth, p.radiusEarth)
}

function isPinned(p: PlanetSpec, k: number, spec: SystemSpec): boolean {
  const base = drawnPlanetPx(spec, p, Z0)
  const bound = moonBoundPx(spec, k, Z0)
  if (!isClamped(base, p, bound)) {
    return false
  }
  const inner = p.moons.reduce((a, m) => (m.xm < a.xm ? m : a))
  return Math.max(clearPxOf(p, base, inner.radiusEarth), MOON_MIN_ORBIT_PX) >= bound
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
        const clearPx = clearPxOf(p, base, p.moons[inner].radiusEarth)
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
        const orbits = moonPathsPx(spec, p, zoom, [])
        expect(orbits.every((orbit) => moonVisible(orbit, drawnPlanetPx(spec, p, zoom)))).toBe(true)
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
        const base = drawnPlanetPx(spec, p, Z0)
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
        const base = drawnPlanetPx(spec, p, Z0)
        const bound = moonBoundPx(spec, k, Z0)
        const radii = moonWorldOrbitsPx(base, p, bound, [])
        const diam = Math.max(...p.moons.map((m) => 2 * moonBasePx(planetRadiusPx(p.radiusEarth), m.radiusEarth, p.radiusEarth)))
        const order = p.moons.map((_m, j) => j).sort((a, b) => p.moons[a].xm - p.moons[b].xm || a - b)
        const inner = order[0]
        expect(radii[inner]).toBeGreaterThanOrEqual(clearPxOf(p, base, p.moons[inner].radiusEarth) - 1e-9)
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
        const base = drawnPlanetPx(spec, p, Z0)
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

  test('a planet drawn larger hides hardly a moon by the time the close-up begins, and a flight to its moons ends no later than Z0 where it did before', () => {
    const hidden = { 360: 0, 399: 0, 400: 0, 420: 0, 600: 0 }
    let moons = 0
    let late = 0
    for (let id = 1; id <= 900; id++) {
      const spec = systemOfStar(1 + (id % 3), id)
      spec.planets.forEach((p, k) => {
        moons += p.moons.length
        for (const zoom of Object.keys(hidden).map(Number) as (keyof typeof hidden)[]) {
          hidden[zoom] += moonPathsPx(spec, p, zoom, []).filter((orbit) => !moonVisible(orbit, drawnPlanetPx(spec, p, zoom))).length
        }
        const before = MOON_MIN_ORBIT_PX / moonBoundPx(spec, k, 1)
        late += p.moons.length > 0 && before <= Z0 && zoomToRevealMoons(spec, k) > Z0 ? 1 : 0
      })
    }
    expect(moons).toBeGreaterThan(3000)
    expect(hidden[360] / moons).toBeLessThan(0.06)
    expect(hidden[399] / moons).toBeLessThan(0.005)
    expect(hidden[400] / moons).toBeLessThan(0.003)
    expect(hidden[420] / moons).toBeLessThan(0.001)
    expect(hidden[600]).toBe(0)
    expect(late).toBe(0)
  })

  test('a moon never comes closer on screen on the way in and a lone one never leaps out, and the disc overtakes only a few lone ones for a while', () => {
    let overtaken = 0
    for (let id = 1; id <= 1499; id++) {
      const spec = systemOfStar(1, id)
      for (const p of spec.planets) {
        if (p.moons.length === 0) {
          continue
        }
        let last: number[] = []
        const seen = p.moons.map(() => false)
        let lost = false
        for (let zoom = 20; zoom < 2 * Z0; zoom *= 1.01) {
          const px = drawnPlanetPx(spec, p, zoom)
          const orbits = moonPathsPx(spec, p, zoom, [])
          orbits.forEach((orbit, j) => {
            const shown = moonVisible(orbit, px)
            lost ||= seen[j] && !shown
            if (last.length > 0) {
              expect(orbit).toBeGreaterThanOrEqual(last[j] - 1e-9)
              if (orbits.length === 1) {
                expect(orbit - last[j] * 1.01).toBeLessThan(1)
              }
            }
            seen[j] = shown
          })
          last = orbits
        }
        if (lost) {
          overtaken++
          expect(p.moons.length).toBe(1)
          expect(moonVisible(moonPathsPx(spec, p, Z0, [])[0], drawnPlanetPx(spec, p, Z0))).toBe(true)
        }
      }
    }
    expect(overtaken).toBe(OVERTAKEN_MOONS)
  }, 30_000)

  test('a planet drawn larger takes no moon path out to a neighbour\'s orbit or into its ring that its own size would not', () => {
    let grown = 0
    let ringed = 0
    for (let id = 1; id <= 1499; id++) {
      const spec = systemOfStar(1, id)
      spec.planets.forEach((p, k) => {
        if (p.moons.length === 0) {
          return
        }
        const own = planetRadiusPx(p.radiusEarth)
        const size = drawnPlanetPx(spec, p, Z0)
        const ring = ringSpecFor(p, planetStateFor(p, starLight(12)).cls)
        const reach = spec.planets.length > 1 ? orbitGapWorld(spec, k) * Z0 : Infinity
        const atOwn = moonWorldOrbitsPx(own, p, moonBoundPx(spec, k, Z0), [])
        grown += size > own * 1.4 ? 1 : 0
        ringed += ring === null ? 0 : 1
        moonPathsPx(spec, p, Z0, []).forEach((path, j) => {
          expect(path >= reach && atOwn[j] < reach).toBe(false)
          expect(ring !== null && path < ring.outer * size && atOwn[j] >= ring.outer * own).toBe(false)
        })
      })
    }
    expect(grown).toBeGreaterThan(2000)
    expect(ringed).toBeGreaterThan(200)
  })

  test('at Z0 and past it every path of the map is the one the close-up lays out', () => {
    for (let id = 1; id <= SYSTEMS; id++) {
      const spec = systemOfStar(1 + (id % 3), id)
      for (const p of spec.planets) {
        const close = closeMoonPathsPx(spec, p, [])
        for (const zoom of [Z0, 1.1 * Z0, 1.5 * Z0, 2 * Z0]) {
          moonPathsPx(spec, p, zoom, []).forEach((orbit, j) => expect(orbit).toBeCloseTo((close[j] * zoom) / Z0, 6))
        }
      }
    }
  })
})
