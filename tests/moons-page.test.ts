import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { MOON_DOT_PX, MOON_HILL_FRACTION, MOON_MIN_ORBIT_PX, moonAnchorInto, moonBoundPx, moonOrbitPx, moonVisible, planetAnchorInto, planetRadiusPx, type Point } from '../src/render/planets'
import { moonPathsPx } from '../src/render/moonLayout'
import { drawnPlanetPx } from '../src/render/planetSize'
import { zoomToRevealMoons } from '../src/render/moonReveal'
import { pickTarget, planetHitReachPx, type PickView } from '../src/render/pick'
import { countMoons, countPlanets, lostCause, orbitGapWorld, systemOfStar } from '../src/systems'
import { moonCardLines } from '../src/ui/describe'
import { LEGEND } from '../src/ui/help'

const SEED = 1
const TIME = 3
const ZOOM = 120
const VIEW_W = 400
const VIEW_H = 300

function starSource(id: number, mask = 0, cut = 0) {
  return { count: 1, kind: [Kind.Star], id: [id], sysId: [id], sysMask: [mask], sysCut: [cut] }
}

function oneStar(id: number): PickView {
  return { count: 1, id: [id], kind: [Kind.Star], x: [0], y: [0], radius: [0.0001], flags: [0] }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.zoom = zoom
  return camera
}

function systemWithMoons(from = 1): number {
  for (let id = from; id < 10000; id++) {
    if (systemOfStar(SEED, id).planets.some((p) => p.moons.length > 0)) {
      return id
    }
  }
  throw new Error('no system with moons')
}

describe('moon count', () => {
  test('the count is the sum of moons over all planets when nothing is lost', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const total = spec.planets.reduce((n, p) => n + p.moons.length, 0)
    expect(countMoons(starSource(id), SEED)).toBe(total)
  })

  test('a stripped planet takes its moons out of the count', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const k = spec.planets.findIndex((p) => p.moons.length > 0 && p.index < 32)
    const mask = 2 ** spec.planets[k].index
    const total = spec.planets.reduce((n, p) => n + p.moons.length, 0)
    expect(countMoons(starSource(id, mask), SEED)).toBe(total - spec.planets[k].moons.length)
  })

  test('planets engulfed by the cut take their moons out too', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const cut = spec.planets[spec.planets.length - 1].x + 1
    const kept = spec.planets.filter((p) => lostCause(p, 0, cut) === null)
    expect(countMoons(starSource(id, 0, cut), SEED)).toBe(kept.reduce((n, p) => n + p.moons.length, 0))
    expect(countPlanets(starSource(id, 0, cut), SEED)).toBe(kept.length)
  })
})

describe('moon designation and card', () => {
  test('moons are named after their planet with Roman numerals from I', () => {
    const id = systemWithMoons()
    const planet = systemOfStar(SEED, id).planets.find((p) => p.moons.length > 0)
    expect(planet).toBeDefined()
    const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']
    planet?.moons.forEach((m, k) => {
      expect(m.name).toBe(`${planet.name} ${numerals[k]}`)
    })
  })

  test('the moon card lines give the title, parent, size and period', () => {
    const id = systemWithMoons()
    const planet = systemOfStar(SEED, id).planets.find((p) => p.moons.length > 0)
    expect(planet).toBeDefined()
    const moon = planet?.moons[0]
    expect(moon).toBeDefined()
    if (planet === undefined || moon === undefined) {
      return
    }
    const lines = moonCardLines(moon, planet.name, 1, planet.period, 'barren')
    expect(lines.title).toBe(`${planet.name} I`)
    expect(lines.type).toBe('Type barren moon')
    expect(lines.parent).toBe(`Orbits ${planet.name}`)
    expect(lines.size).toMatch(/^Radius \d+\.\d{2} Earth$/)
    expect(lines.period.startsWith('Period ')).toBe(true)
  })

  test('the legend lists moons', () => {
    expect(LEGEND.map((e) => e.name)).toContain('Moon')
  })
})

describe('moon orbit bound', () => {
  test('the bound is 0.35 of the drawn gap to the nearest neighbouring orbit, in pixels at this zoom', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const k = spec.planets.findIndex((p) => p.moons.length > 0)
    const gap = orbitGapWorld(spec, k)
    expect(moonBoundPx(spec, k, 90)).toBeCloseTo(MOON_HILL_FRACTION * gap * 90, 9)
    expect(moonBoundPx(spec, k, 180)).toBeCloseTo(2 * moonBoundPx(spec, k, 90), 9)
  })

  test('every moon orbit is at most the bound, and larger moons sit further out', () => {
    for (let id = 1; id < 400; id++) {
      const spec = systemOfStar(SEED, id)
      spec.planets.forEach((p, k) => {
        const bound = moonBoundPx(spec, k, 150)
        const orbits = [...p.moons]
          .sort((a, b) => a.xm - b.xm)
          .map((m) => moonOrbitPx(planetRadiusPx(p.radiusEarth), m, bound))
        orbits.forEach((o, n) => {
          expect(o).toBeLessThanOrEqual(bound)
          if (n > 0) {
            expect(o).toBeGreaterThanOrEqual(orbits[n - 1])
          }
        })
      })
    }
  })

  test('zoomToRevealMoons is the first zoom where every moon has its least path and stands clear of its planet', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const k = spec.planets.findIndex((p) => p.moons.length > 0)
    const zoom = zoomToRevealMoons(spec, k)
    const p = spec.planets[k]
    const all = (z: number): boolean => moonPathsPx(spec, p, z, []).every((orbit) => moonVisible(orbit, drawnPlanetPx(spec, p, z)))
    expect(all(zoom)).toBe(true)
    expect(all(zoom / 1.03)).toBe(false)
  })

  test('a moon orbit below the minimum, or on its planet\'s disc, is not visible', () => {
    expect(moonVisible(MOON_MIN_ORBIT_PX, 1)).toBe(true)
    expect(moonVisible(MOON_MIN_ORBIT_PX - 0.01, 1)).toBe(false)
    expect(moonVisible(6, 6)).toBe(false)
    expect(moonVisible(6.5, 6)).toBe(true)
  })
})

describe('moon drawing and picking', () => {
  test('a moon sits on a circle around its planet whose radius is its orbit in pixels', () => {
    const id = systemWithMoons()
    const spec = systemOfStar(SEED, id)
    const k = spec.planets.findIndex((p) => p.moons.length > 0)
    const planet = spec.planets[k]
    const px = planetRadiusPx(planet.radiusEarth)
    const orbit = moonOrbitPx(px, planet.moons[0], moonBoundPx(spec, k, 150))
    const at: Point = { x: 0, y: 0 }
    for (const t of [0, 5, 17]) {
      moonAnchorInto(at, 0, 0, orbit, planet.moons[0], t)
      expect(Math.hypot(at.x, at.y)).toBeCloseTo(orbit, 9)
    }
  })

  test('a click on a visible moon picks the moon, not its planet', () => {
    let found: { id: number; planetIndex: number; moonIndex: number; x: number; y: number } | null = null
    for (let id = 1; id < 10000 && found === null; id++) {
      const spec = systemOfStar(SEED, id)
      for (let k = 0; k < spec.planets.length && found === null; k++) {
        const p = spec.planets[k]
        if (p.moons.length === 0) {
          continue
        }
        const camera = cameraAt(ZOOM)
        const planetAt = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, p, TIME)
        const px = drawnPlanetPx(spec, p, ZOOM)
        const orbit = moonPathsPx(spec, p, ZOOM, [])[0]
        if (!moonVisible(orbit, px)) {
          continue
        }
        const at: Point = { x: 0, y: 0 }
        moonAnchorInto(at, planetAt.x, planetAt.y, orbit, p.moons[0], TIME)
        found = { id, planetIndex: k, moonIndex: 0, x: at.x, y: at.y }
      }
    }
    expect(found).not.toBeNull()
    if (found === null) {
      return
    }
    const camera = cameraAt(ZOOM)
    const hit = pickTarget(oneStar(found.id), camera, found.x, found.y, TIME, SEED, 0)
    expect(hit).toEqual({ kind: 'moon', starIndex: 0, starId: found.id, planetIndex: found.planetIndex, moonIndex: found.moonIndex })
  })

  test('a hidden moon is not pickable: where it would sit, the hit is not a moon', () => {
    const zoom = 40
    let found: { id: number; planetIndex: number; x: number; y: number } | null = null
    for (let id = 1; id < 20000 && found === null; id++) {
      const spec = systemOfStar(SEED, id)
      for (let k = 0; k < spec.planets.length && found === null; k++) {
        const p = spec.planets[k]
        const px = drawnPlanetPx(spec, p, zoom)
        if (p.moons.length === 0 || moonVisible(moonOrbitPx(px, p.moons[0], moonBoundPx(spec, k, zoom)), px)) {
          continue
        }
        const camera = cameraAt(zoom)
        const planetAt = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, p, TIME)
        const wouldBe = moonOrbitPx(px, p.moons[0], Number.POSITIVE_INFINITY)
        found = { id, planetIndex: k, x: planetAt.x + wouldBe, y: planetAt.y }
      }
    }
    expect(found).not.toBeNull()
    if (found === null) {
      return
    }
    const hit = pickTarget(oneStar(found.id), cameraAt(zoom), found.x, found.y, TIME, SEED, 0)
    expect(hit?.kind === 'moon').toBe(false)
  })

  test('the moon hit zone uses the planet rule with a one pixel body', () => {
    expect(planetHitReachPx(MOON_DOT_PX, false) * ART_SCALE).toBe(12)
    expect(planetHitReachPx(MOON_DOT_PX, true) * ART_SCALE).toBe(20)
  })
})

describe('planet hit zone formula', () => {
  test('reach is the drawn radius plus 9 css px, with a 12 css px floor for a mouse and 20 for touch', () => {
    expect(planetHitReachPx(0, false) * ART_SCALE).toBe(12)
    expect(planetHitReachPx(1, false) * ART_SCALE).toBe(12)
    expect(planetHitReachPx(4, false) * ART_SCALE).toBe(4 * ART_SCALE + 9)
    expect(planetHitReachPx(0, true) * ART_SCALE).toBe(20)
    expect(planetHitReachPx(4, true) * ART_SCALE).toBe(4 * ART_SCALE + 9)
  })
})
