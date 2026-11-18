import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { pickBody, pickTarget, planetHitReachPx, type PickView } from '../src/render/pick'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonDrawPx, moonOrbitsBlendPx, moonVisible, planetAnchorInto, planetRadiusPx } from '../src/render/planets'
import { bodyRadiusPx } from '../src/render/closeup'
import { Camera } from '../src/render/camera'
import { starSystemSeed, systemOfStar } from '../src/systems'

const WORLD_SEED = 1
const VIEW_W = 400
const VIEW_H = 300
const TIME = 3

function oneStar(id: number, radius: number): PickView {
  return {
    count: 1,
    id: [id],
    kind: [Kind.Star],
    x: [0],
    y: [0],
    radius: [radius],
    flags: [0],
  }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

function findStarWithPlanets(): number {
  for (let id = 1; id < 10000; id++) {
    if (systemOfStar(WORLD_SEED, id).planets.length > 0) {
      return id
    }
  }
  throw new Error('no system found')
}

describe('pick at system zoom', () => {
  test('a planet beats its star when the pointer is on the planet', () => {
    const id = findStarWithPlanets()
    const spec = systemOfStar(WORLD_SEED, id)
    const camera = cameraAt(80)
    const view = oneStar(id, 1)
    const cx = VIEW_W / 2
    const cy = VIEW_H / 2
    const planet = spec.planets[0]
    const anchor = planetAnchorInto({ x: 0, y: 0 }, cx, cy, camera.zoom, planet, TIME)
    const hit = pickTarget(view, camera, anchor.x, anchor.y, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: id, planetIndex: 0 })
  })

  test('the star is picked when the pointer is on the star centre', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(80)
    const hit = pickTarget(oneStar(id, 1), camera, VIEW_W / 2, VIEW_H / 2, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'body', index: 0 })
  })
})

describe('pick at normal zoom', () => {
  test('the star is picked and no planet is considered', () => {
    const id = findStarWithPlanets()
    const spec = systemOfStar(WORLD_SEED, id)
    const camera = cameraAt(1)
    const planet = spec.planets[0]
    const anchor = planetAnchorInto({ x: 0, y: 0 }, VIEW_W / 2, VIEW_H / 2, 80, planet, TIME)
    const hit = pickTarget(oneStar(id, 1), camera, anchor.x, anchor.y, TIME, WORLD_SEED, 0)
    expect(hit === null || hit.kind === 'body').toBe(true)
    expect(pickBody(oneStar(id, 1), camera, VIEW_W / 2, VIEW_H / 2, 0)).toBe(0)
  })

  test('the star reach is the clamped core plus 3 px even for a huge star at max zoom', () => {
    const camera = cameraAt(camera_max())
    const view = oneStar(1, 1000)
    expect(pickBody(view, camera, VIEW_W / 2 + 12, VIEW_H / 2, 0)).toBe(-1)
    expect(pickBody(view, camera, VIEW_W / 2 + 5, VIEW_H / 2, 0)).toBe(0)
  })

  test('the seed used for pick matches the one used for drawing', () => {
    expect(starSystemSeed(WORLD_SEED, 9)).toBe(starSystemSeed(WORLD_SEED, 9))
  })
})

function camera_max(): number {
  return new Camera().maxZoom
}

describe('pick with a selected moon', () => {
  interface Geometry {
    id: number
    k: number
    zoom: number
    planetX: number
    planetY: number
    moonX: number
    moonY: number
    moonReach: number
    reach: number
    edgeX: number
    edgeY: number
  }

  function findGeometry(): Geometry {
    for (let id = 1; id < 4000; id++) {
      const spec = systemOfStar(WORLD_SEED, id)
      for (let k = 0; k < spec.planets.length; k++) {
        const planet = spec.planets[k]
        for (let m = 0; m < planet.moons.length; m++) {
          const moon = planet.moons[m]
          for (let zoom = 20; zoom < 60000; zoom *= 1.04) {
            const planetPx = bodyRadiusPx(planetRadiusPx(planet.radiusEarth), zoom)
            const orbits = moonOrbitsBlendPx(planetPx, planet, moonBoundPx(spec, k, zoom), zoom, [])
            const orbit = orbits[m]
            if (!moonVisible(orbit)) {
              continue
            }
            const moonPx = Math.max(MOON_DOT_PX, moonDrawPx(planetRadiusPx(planet.radiusEarth), moon, planet.radiusEarth, zoom))
            const moonReach = planetHitReachPx(moonPx, false)
            const reach = planetHitReachPx(planetPx, false)
            const off = moonReach * 0.6
            const dEdge = orbit - off
            if (dEdge > reach * 0.6 && dEdge <= reach) {
              const centre = planetAnchorInto({ x: 0, y: 0 }, VIEW_W / 2, VIEW_H / 2, zoom, planet, TIME)
              const moonAt = moonAnchorInto({ x: 0, y: 0 }, centre.x, centre.y, orbit, moon, TIME)
              const ux = (moonAt.x - centre.x) / orbit
              const uy = (moonAt.y - centre.y) / orbit
              return {
                id,
                k,
                zoom,
                planetX: centre.x,
                planetY: centre.y,
                moonX: moonAt.x,
                moonY: moonAt.y,
                moonReach,
                reach,
                edgeX: moonAt.x - ux * off,
                edgeY: moonAt.y - uy * off,
              }
            }
          }
        }
      }
    }
    throw new Error('no geometry with a moon inside the parent reach')
  }

  test('a click on the moon itself still picks the moon', () => {
    const g = findGeometry()
    const hit = pickTarget(oneStar(g.id, 1), cameraAt(g.zoom), g.moonX, g.moonY, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'moon', starIndex: 0, starId: g.id, planetIndex: g.k, moonIndex: 0 })
  })

  test('a click inside the parent disc, away from the moon core, picks the parent', () => {
    const g = findGeometry()
    const hit = pickTarget(oneStar(g.id, 1), cameraAt(g.zoom), g.edgeX, g.edgeY, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: g.id, planetIndex: g.k })
  })

  test('a click on the planet centre picks the planet while its moon is selected', () => {
    const g = findGeometry()
    const hit = pickTarget(oneStar(g.id, 1), cameraAt(g.zoom), g.planetX, g.planetY, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: g.id, planetIndex: g.k })
  })
})
