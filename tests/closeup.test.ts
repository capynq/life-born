import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import {
  CLOSE_FADE_FROM,
  CLOSE_FADE_TO,
  Z0,
  bodyRadiusPx,
  closeAlpha,
  closeCameraPose,
  closeFillPx,
  closeFrameFor,
  closeMaxZoom,
  closeFrameZoom,
  DEEP_FILL_FRACTION,
  DEEP_MAX_PX,
  endShare,
  closeScreenInto,
  familyZoom,
  MOON_MIN_BASE_PX,
  moonBasePx,
} from '../src/render/closeup'
import { Starfield } from '../src/render/background'
import { Framebuffer } from '../src/render/framebuffer'
import { disc, moonDrawPx, moonBoundPx, moonOrbitPx, planetAnchorInto, planetRadiusPx } from '../src/render/planets'
import { pickTarget, type PickView } from '../src/render/pick'
import { ART_SCALE } from '../src/config'
import { generateSystem, systemOfStar } from '../src/systems'

const WORLD_SEED = 1
const VIEW_W = 400
const VIEW_H = 300
const TIME = 3
const TOLERANCE = 1e-9
const ZOOMS = [1, 50, 200, Z0, 401, 800, 1600, 3200, 6000, 13000, 60000]

function oneStar(id: number): PickView {
  return { count: 1, id: [id], kind: [Kind.Star], x: [0], y: [0], radius: [1], flags: [0] }
}

function findStarWithPlanets(): number {
  for (let id = 1; id < 10000; id++) {
    if (systemOfStar(WORLD_SEED, id).planets.length > 0) {
      return id
    }
  }
  throw new Error('no system found')
}

describe('size law', () => {
  test('planet radius and moon orbit equal today at Z0 and are monotonic in zoom', () => {
    const spec = generateSystem(21)
    spec.planets.forEach((p, k) => {
      const base = planetRadiusPx(p.radiusEarth)
      expect(Math.abs(bodyRadiusPx(base, Z0) - base)).toBeLessThanOrEqual(TOLERANCE)
      const bound = moonBoundPx(spec, k, Z0)
      p.moons.forEach((m) => {
        const today = moonOrbitPx(base, m, bound)
        expect(Math.abs(moonOrbitPx(bodyRadiusPx(base, Z0), m, bound) - today)).toBeLessThanOrEqual(TOLERANCE)
      })
      let prevRadius = -Infinity
      let prevOrbit = p.moons.map(() => -Infinity)
      for (const zoom of ZOOMS) {
        const radius = bodyRadiusPx(base, zoom)
        expect(radius).toBeGreaterThanOrEqual(prevRadius)
        prevRadius = radius
        p.moons.forEach((m, j) => {
          const orbit = moonOrbitPx(radius, m, moonBoundPx(spec, k, zoom))
          expect(orbit).toBeGreaterThanOrEqual(prevOrbit[j])
          prevOrbit[j] = orbit
        })
      }
    })
  })

  test('above Z0 the moon orbit in world units does not change with zoom', () => {
    const spec = generateSystem(21)
    const p = spec.planets[4]
    const base = planetRadiusPx(p.radiusEarth)
    const worldAt = (zoom: number, j: number): number =>
      moonOrbitPx(bodyRadiusPx(base, zoom), p.moons[j], moonBoundPx(spec, 4, zoom)) / zoom
    for (let j = 0; j < p.moons.length; j++) {
      expect(Math.abs(worldAt(1e4, j) - worldAt(5e4, j))).toBeLessThanOrEqual(1e-9 * worldAt(1e4, j))
    }
  })

  test('moon base is a share of the planet base and drawn only above Z0', () => {
    const spec = generateSystem(21)
    const p = spec.planets[4]
    const base = planetRadiusPx(p.radiusEarth)
    const moon = p.moons[0]
    const share = moonBasePx(base, moon.radiusEarth, p.radiusEarth)
    expect(share).toBeGreaterThanOrEqual(MOON_MIN_BASE_PX)
    expect(share).toBeLessThanOrEqual(base)
    expect(share).toBeCloseTo(Math.max(MOON_MIN_BASE_PX, Math.min(base, (base * moon.radiusEarth) / p.radiusEarth)), 9)
    expect(moonDrawPx(base, moon, p.radiusEarth, Z0)).toBe(0)
    expect(moonDrawPx(base, moon, p.radiusEarth, 4 * Z0)).toBeGreaterThanOrEqual(1)
  })

  test('the free max zoom stays at Z0', () => {
    expect(new Camera().maxZoom).toBe(Z0)
    expect(Z0 * ART_SCALE).toBe(1200)
  })
})

describe('close-up framing', () => {
  test('the wheel cap goes past the Enter frame, to the deep end size at the same share, never past deep_max_px (LB-122)', () => {
    const artW = 427
    const artH = 240
    for (const radiusEarth of [0.5, 1, 3, 10]) {
      const base = planetRadiusPx(radiusEarth)
      const target = { basePx: base, ringOuter: 0 }
      const deep = bodyRadiusPx(base, closeMaxZoom(target, artW, artH))
      expect(closeMaxZoom(target, artW, artH)).toBeGreaterThan(closeFrameZoom(target, artW, artH))
      expect(deep).toBeCloseTo(Math.min(DEEP_MAX_PX, DEEP_FILL_FRACTION * artH) * endShare(base), 6)
      expect(deep).toBeLessThanOrEqual(DEEP_MAX_PX)
    }
    const hole = { basePx: 2, ringOuter: 0, fixedPx: 24 }
    expect(closeMaxZoom(hole, artW, artH)).toBe(closeFrameZoom(hole, artW, artH))
    const dwarf = { basePx: 2, ringOuter: 0, fixedPx: 80, deepPx: 160 }
    expect(bodyRadiusPx(2, closeMaxZoom(dwarf, artW, artH))).toBeCloseTo(160, 6)
  })

  test('closeFrameZoom ends each world at its size share of the fill radius, bigger worlds bigger', () => {
    const artW = 427
    const artH = 240
    const fill = closeFillPx(artW, artH, 0)
    expect(fill).toBeCloseTo(0.42 * artH, 9)
    let last = 0
    for (const radiusEarth of [0.5, 1, 3, 10]) {
      const base = planetRadiusPx(radiusEarth)
      const zoom = closeFrameZoom({ basePx: base, ringOuter: 0 }, artW, artH)
      const end = bodyRadiusPx(base, zoom)
      expect(Math.abs(end - fill * endShare(base))).toBeLessThanOrEqual(0.5)
      expect(end).toBeGreaterThan(last)
      last = end
    }
  })

  test('the fill radius is capped at 200 art px and a ringed world fits its ring', () => {
    expect(closeFillPx(10000, 10000, 0)).toBe(200)
    const ringed = closeFillPx(427, 240, 2)
    expect(ringed).toBeCloseTo(0.23 * 240, 9)
    expect(2 * ringed).toBeLessThanOrEqual(0.46 * 240 + TOLERANCE)
  })

  test('family zoom holds a moonless planet at 24 px and clamps the planet to 10 to 40 px', () => {
    const base = planetRadiusPx(3)
    expect(bodyRadiusPx(base, familyZoom(base, 0, 427, 240))).toBeCloseTo(24, 9)
    const outer = 1e-6
    const radius = bodyRadiusPx(base, familyZoom(base, outer, 427, 240))
    expect(radius).toBeGreaterThanOrEqual(10 - TOLERANCE)
    expect(radius).toBeLessThanOrEqual(40 + TOLERANCE)
  })

  test('the focus stays on the view centre at |x| = 3000 and zoom 1.6e5', () => {
    const star = { x: 3000, y: -2000 }
    const focus = { dx: 1.37, dy: -0.25 }
    const zoom = 1.6e5
    const frame = closeFrameFor(star.x, star.y, focus, zoom, 426, 240)
    const out = closeScreenInto({ x: 0, y: 0 }, frame, focus.dx, focus.dy)
    expect(out.x).toBe(frame.viewCx)
    expect(out.y).toBe(frame.viewCy)

    const camera = new Camera()
    camera.setView(426, 240)
    camera.zoom = zoom
    const pose = closeCameraPose(frame)
    camera.x = pose.x
    camera.y = pose.y
    for (const dx of [focus.dx, -0.8, 2.4]) {
      const dy = dx * 0.5
      const naiveX = camera.worldToScreenX(star.x + dx)
      const naiveY = camera.worldToScreenY(star.y + dy)
      const analytic = closeScreenInto({ x: 0, y: 0 }, frame, dx, dy)
      expect(Math.abs(naiveX - analytic.x)).toBeLessThan(1e-3)
      expect(Math.abs(naiveY - analytic.y)).toBeLessThan(1e-3)
    }
  })

  test('the close-up alpha is 1 at 3 Z0 and 0 at 8 Z0 and falls in between', () => {
    expect(CLOSE_FADE_FROM).toBe(3 * Z0)
    expect(CLOSE_FADE_TO).toBe(8 * Z0)
    expect(closeAlpha(Z0)).toBe(1)
    expect(closeAlpha(CLOSE_FADE_FROM)).toBe(1)
    expect(closeAlpha(CLOSE_FADE_TO)).toBe(0)
    expect(closeAlpha(1e6)).toBe(0)
    const mid = closeAlpha((CLOSE_FADE_FROM + CLOSE_FADE_TO) / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(closeAlpha(4 * Z0)).toBeGreaterThan(closeAlpha(6 * Z0))
  })
})

describe('close-up drawing and picking', () => {
  test('pick hits the scaled disc', () => {
    const id = findStarWithPlanets()
    const spec = systemOfStar(WORLD_SEED, id)
    const zoom = 4000
    const camera = new Camera()
    camera.setView(VIEW_W, VIEW_H)
    camera.x = 0
    camera.y = 0
    camera.zoom = zoom
    const view = oneStar(id)
    const cx = camera.worldToScreenX(0)
    const cy = camera.worldToScreenY(0)
    const k = Math.max(0, spec.planets.findIndex((p) => p.moons.length === 0))
    const planet = spec.planets[k]
    const anchor = planetAnchorInto({ x: 0, y: 0 }, cx, cy, zoom, planet, TIME)
    const radius = bodyRadiusPx(planetRadiusPx(planet.radiusEarth), zoom)
    expect(radius).toBeGreaterThan(planetRadiusPx(planet.radiusEarth))
    const hit = pickTarget(view, camera, anchor.x + 0.8 * radius, anchor.y, TIME, WORLD_SEED, 0)
    expect(hit).toEqual({ kind: 'planet', starIndex: 0, starId: id, planetIndex: k })
  })

  test('an off-screen 1200 px disc writes no pixels and an on-screen one does', () => {
    const fb = new Framebuffer(100, 80)
    fb.clear(0)
    disc(fb, -3000, 40, 1200, 5, 6, 0.65, 1)
    expect(fb.pixels.every((v) => v === 0)).toBe(true)
    disc(fb, 50, 40, 1200, 5, 6, 0.65, 1)
    expect(fb.pixels.some((v) => v !== 0)).toBe(true)
  })

  test('starfield positions are equal at Z0 and at zoom 6e4', () => {
    const field = new Starfield(7)
    const camera = new Camera()
    camera.x = 1000
    camera.y = -300
    const a = new Framebuffer(200, 120)
    const b = new Framebuffer(200, 120)
    camera.zoom = Z0
    field.draw(a, camera, 1.5)
    camera.zoom = 6e4
    field.draw(b, camera, 1.5)
    expect(a.pixels).toEqual(b.pixels)
    expect(a.pixels.some((v) => v !== 0)).toBe(true)
  })
})
