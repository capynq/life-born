import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, FollowCentre, ViewGlide } from '../src/render/camera'
import { pickTarget, planetHitReachPx, type PickView } from '../src/render/pick'
import { MOON_DOT_PX, moonAnchorInto, moonBoundPx, moonOrbitPx, moonVisible, planetAnchorInto, planetRadiusPx, type Point } from '../src/render/planets'
import { drawnPlanetPx } from '../src/render/planetSize'
import { retarget, Selection } from '../src/ui/selection'
import { systemOfStar } from '../src/systems'

const WORLD_SEED = 1
const VIEW_W = 400
const VIEW_H = 300
const TIME = 3
const ZOOM = 80

function oneStar(id: number, radius: number): PickView {
  return { count: 1, id: [id], kind: [Kind.Star], x: [0], y: [0], radius: [radius], flags: [0] }
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.zoom = zoom
  return camera
}

function findStarWithPlanets(from = 1): number {
  for (let id = from; id < 10000; id++) {
    if (systemOfStar(WORLD_SEED, id).planets.length > 0) {
      return id
    }
  }
  throw new Error('no system found')
}

function zoneCovers(spec: ReturnType<typeof systemOfStar>, camera: Camera, starX: number, starY: number, x: number, y: number, touch: boolean): boolean {
  if (Math.hypot(starX - x, starY - y) <= STAR_PROBE_CLEAR_PX) {
    return true
  }
  const anchor: Point = { x: 0, y: 0 }
  const moonAt: Point = { x: 0, y: 0 }
  for (let k = 0; k < spec.planets.length; k++) {
    const p = spec.planets[k]
    planetAnchorInto(anchor, starX, starY, camera.zoom, p, TIME)
    const px = drawnPlanetPx(spec, p, camera.zoom)
    if (Math.hypot(anchor.x - x, anchor.y - y) <= planetHitReachPx(px, touch)) {
      return true
    }
    const bound = p.moons.length > 0 ? moonBoundPx(spec, k, camera.zoom) : 0
    for (const moon of p.moons) {
      const orbit = moonOrbitPx(px, moon, bound)
      if (!moonVisible(orbit, px)) {
        continue
      }
      moonAnchorInto(moonAt, anchor.x, anchor.y, orbit, moon, TIME)
      if (Math.hypot(moonAt.x - x, moonAt.y - y) <= planetHitReachPx(MOON_DOT_PX, touch)) {
        return true
      }
    }
  }
  return false
}

function probeBeyondZones(id: number, camera: Camera, from: number, to: number, touch: boolean): { x: number; y: number; d: number } {
  const spec = systemOfStar(WORLD_SEED, id)
  const starX = camera.worldToScreenX(0)
  const starY = camera.worldToScreenY(0)
  const anchor = planetAnchorInto({ x: 0, y: 0 }, starX, starY, camera.zoom, spec.planets[0], TIME)
  for (let d = from; d <= to; d += PROBE_STEP_PX) {
    for (let k = 0; k < PROBE_ANGLES; k++) {
      const a = (2 * Math.PI * k) / PROBE_ANGLES
      const x = anchor.x + d * Math.cos(a)
      const y = anchor.y + d * Math.sin(a)
      if (!zoneCovers(spec, camera, starX, starY, x, y, touch)) {
        return { x, y, d }
      }
    }
  }
  throw new Error('no probe point outside every zone')
}

const STAR_PROBE_CLEAR_PX = 6
const PROBE_STEP_PX = 0.25
const PROBE_ANGLES = 72

describe('planet hit zone', () => {
  test('the zone is at least 12 css px for a mouse', () => {
    expect(planetHitReachPx(0, false) * ART_SCALE).toBe(12)
    expect(planetHitReachPx(1, false) * ART_SCALE).toBe(12)
  })

  test('the zone is the drawn radius plus 9 css px when that is larger', () => {
    expect(planetHitReachPx(10, false) * ART_SCALE).toBe(10 * ART_SCALE + 9)
  })

  test('a touch pointer gets at least 20 css px', () => {
    expect(planetHitReachPx(0, true) * ART_SCALE).toBe(20)
    expect(planetHitReachPx(2, true) * ART_SCALE).toBe(20)
    expect(planetHitReachPx(10, true) * ART_SCALE).toBe(10 * ART_SCALE + 9)
  })

  test('a planet next to a big star is still picked when the pointer is on the planet', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(ZOOM)
    const spec = systemOfStar(WORLD_SEED, id)
    const anchor = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, spec.planets[0], TIME)
    const hit = pickTarget(oneStar(id, 1), camera, anchor.x, anchor.y, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: id, planetIndex: 0 })
  })

  test('the zone edge is inside the hit and the next pixel outside is a miss', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(ZOOM)
    const spec = systemOfStar(WORLD_SEED, id)
    const planet = spec.planets[0]
    const reach = planetHitReachPx(planetRadiusPx(planet.radiusEarth), false)
    const anchor: Point = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, planet, TIME)
    const tiny = oneStar(id, 0.0001)
    expect(pickTarget(tiny, camera, anchor.x + reach * 0.95, anchor.y, TIME, WORLD_SEED, 0)?.kind).toBe('planet')
    const beyond = probeBeyondZones(id, camera, reach + 0.5, reach + 200, false)
    expect(pickTarget(tiny, camera, beyond.x, beyond.y, TIME, WORLD_SEED, 0)).toBeNull()
  })

  test('a touch pointer reaches a planet that a mouse pointer misses', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(ZOOM)
    const spec = systemOfStar(WORLD_SEED, id)
    const planet = spec.planets[0]
    const drawn = planetRadiusPx(planet.radiusEarth)
    const mouseReach = planetHitReachPx(drawn, false)
    const touchReach = planetHitReachPx(drawn, true)
    const anchor: Point = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, planet, TIME)
    const tiny = oneStar(id, 0.0001)
    const beyond = probeBeyondZones(id, camera, mouseReach + 0.5, touchReach - 0.5, false)
    expect(anchor.x + beyond.d).toBeLessThan(anchor.x + touchReach)
    expect(pickTarget(tiny, camera, beyond.x, beyond.y, TIME, WORLD_SEED, 0, false)).toBeNull()
    expect(pickTarget(tiny, camera, beyond.x, beyond.y, TIME, WORLD_SEED, 0, true)?.kind).toBe('planet')
  })
})

describe('selecting a sibling while following', () => {
  test('a sibling planet of the followed star is picked from its on-screen position', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(ZOOM)
    const spec = systemOfStar(WORLD_SEED, id)
    if (spec.planets.length < 2) {
      throw new Error('need a system with two planets')
    }
    const sibling = spec.planets[1]
    const anchor = planetAnchorInto({ x: 0, y: 0 }, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, sibling, TIME)
    const hit = pickTarget(oneStar(id, 0.0001), camera, anchor.x, anchor.y, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: id, planetIndex: 1 })
  })

  test('re-targeting while following keeps the follow on the new target', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow()
    retarget(selection, 20, true)
    expect(selection.id).toBe(20)
    expect(selection.following).toBe(true)
  })

  test('re-targeting the same body keeps the follow', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow()
    retarget(selection, 10, true)
    expect(selection.following).toBe(true)
  })

  test('re-targeting without a kept follow leaves the new target unfollowed', () => {
    const selection = new Selection()
    selection.select(10)
    retarget(selection, 20, false)
    expect(selection.id).toBe(20)
    expect(selection.following).toBe(false)
  })

  test('a click on empty space beyond every zone is a miss', () => {
    const id = findStarWithPlanets()
    const camera = cameraAt(ZOOM)
    expect(pickTarget(oneStar(id, 0.0001), camera, 2, 2, TIME, WORLD_SEED, 0)).toBeNull()
  })
})

describe('transient misses while following', () => {
  test('a single missed lookup keeps the selection and the follow', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow()
    expect(selection.observe(false)).toBe('absorbed')
    expect(selection.following).toBe(true)
    expect(selection.observe(true)).toBe('tracking')
    expect(selection.following).toBe(true)
  })

  test('an absent selection and its follow stay until the player ends them', () => {
    const selection = new Selection()
    selection.select(10)
    selection.toggleFollow()
    for (let k = 0; k < 1000; k++) {
      expect(selection.observe(false)).toBe('absorbed')
    }
    expect(selection.id).toBe(10)
    expect(selection.following).toBe(true)
    selection.clear()
    expect(selection.observe(false)).toBe('none')
  })
})

describe('strip zoom target', () => {
  test('a shallow view is raised to at least the system view zoom', () => {
    const camera = cameraAt(10)
    expect(camera.stripZoom()).toBe(camera.systemViewZoom())
  })

  test('a deeper view steps by 1.35', () => {
    const camera = cameraAt(200)
    expect(camera.stripZoom()).toBeCloseTo(200 * 1.35, 9)
  })

  test('the step is capped at the maximum zoom', () => {
    const camera = cameraAt(300)
    expect(camera.stripZoom()).toBe(camera.maxZoom)
  })
})

describe('glide to follow hand-off', () => {
  test('the camera stays within 1 art px of the moving planet on the hand-off tick', () => {
    const camera = cameraAt(50)
    const glide = new ViewGlide()
    const follow = new FollowCentre()
    const goalAt = (t: number) => ({ x: 100 + 0.3 * t, y: -20 + 0.2 * t, zoom: camera.stripZoom() + 0.001 * t })
    glide.start(camera.pose(), 0)
    let t = 0
    while (glide.active) {
      t += 16
      const pose = glide.step(t, goalAt(t))
      if (pose) {
        camera.setPose(pose)
      }
    }
    follow.follow('p1:0', goalAt(t).x, goalAt(t).y, camera, t)
    expect(Math.abs(camera.x - goalAt(t).x)).toBeLessThanOrEqual(1)
    expect(Math.abs(camera.y - goalAt(t).y)).toBeLessThanOrEqual(1)
  })
})
