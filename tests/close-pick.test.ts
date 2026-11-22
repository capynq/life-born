import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { CloseRigs, buildCloseScene, moonWorldOrbit, type CloseScene } from '../src/render/closeScene'
import { Z0, moonBasePx } from '../src/render/closeup'
import { pickTarget, pickWithClose, type PickHit, type PickView } from '../src/render/pick'
import { moonAnchorInto, planetAnchorInto, planetRadiusPx, type Point } from '../src/render/planets'
import { drawnOffsetInto, systemOfStar, type Offset } from '../src/systems'

/* Owner report: following the moon Duthera c I in close-up, the parent planet's hover and click area sat ~200 px away
   from where it was drawn, so a click on the drawn planet missed and backed the camera out. */
const SEED = 4103374828
const VIEW_W = 427
const VIEW_H = 267
const TIME = 3.7

function moonySystem(): { sysId: number; planetIndex: number } {
  for (let sysId = 1; sysId < 20000; sysId++) {
    const spec = systemOfStar(SEED, sysId)
    const k = spec.planets.findIndex((p) => p.moons.length >= 2)
    if (k >= 0) {
      return { sysId, planetIndex: k }
    }
  }
  throw new Error('no system with a two-moon planet')
}

const { sysId, planetIndex } = moonySystem()
const spec = systemOfStar(SEED, sysId)
const planet = spec.planets[planetIndex]

const view: PickView = {
  count: 1,
  id: [sysId],
  kind: [Kind.Star],
  x: [0],
  y: [0],
  radius: [1],
  sysId: [sysId],
  sysMask: [0],
  sysCut: [0],
}

function focusWorld(moonIndex: number | null): Point {
  const off: Offset = { dx: 0, dy: 0 }
  drawnOffsetInto(off, planet.x, planet.e, planet.omega, planet.m0, planet.period, TIME)
  const out = { x: off.dx, y: off.dy }
  if (moonIndex !== null) {
    const m: Point = { x: 0, y: 0 }
    moonAnchorInto(m, 0, 0, moonWorldOrbit(spec, planetIndex, moonIndex), planet.moons[moonIndex], TIME)
    out.x += m.x
    out.y += m.y
  }
  return out
}

function stage(zoom: number, moonIndex: number | null): { camera: Camera; scene: CloseScene } {
  const camera = new Camera()
  camera.setView(VIEW_W, VIEW_H)
  camera.maxZoom = 1e7
  const f = focusWorld(moonIndex)
  camera.x = f.x
  camera.y = f.y
  camera.zoom = zoom
  const scene = buildCloseScene(new CloseRigs(), {
    starId: sysId,
    spec,
    starSeed: 1,
    planetIndex,
    moonIndex: moonIndex ?? -1,
    mass: 12,
    zoom,
    time: TIME,
    viewW: VIEW_W,
    viewH: VIEW_H,
  })
  if (scene === null) {
    throw new Error('no close scene')
  }
  return { camera, scene }
}

const bodyOf = (hit: PickHit | null): string =>
  hit === null ? 'none' : hit.kind === 'body' ? `star${hit.index}` : hit.kind === 'planet' ? `p${hit.planetIndex}` : `m${hit.planetIndex}:${hit.moonIndex}`

function uncovered(scene: CloseScene, k: number): boolean {
  const a = scene.actors[k]
  return scene.actors.every((b, j) => j === k || b.layer < a.layer || Math.hypot(b.sx - a.sx, b.sy - a.sy) > b.r + 2)
}

describe('close-up hit areas are where the close-up drew the bodies', () => {
  const cases: { name: string; zoom: number; moon: number | null }[] = [
    { name: 'family stop, planet focus', zoom: 4 * Z0, moon: null },
    { name: 'close stop, planet focus', zoom: 60 * Z0, moon: null },
    { name: 'close stop, moon focus', zoom: 400 * Z0, moon: 0 },
    { name: 'family stop, moon focus', zoom: 6 * Z0, moon: 1 },
  ]
  for (const c of cases) {
    test(`${c.name}: a pick at each drawn body selects that body`, () => {
      const { camera, scene } = stage(c.zoom, c.moon)
      let checked = 0
      scene.actors.forEach((a, k) => {
        const onCanvas = a.sx >= 0 && a.sx <= VIEW_W && a.sy >= 0 && a.sy <= VIEW_H
        if (!onCanvas || !uncovered(scene, k)) {
          return
        }
        const hit = pickWithClose(view, camera, a.sx, a.sy, TIME, SEED, 0, false, scene)
        expect(bodyOf(hit)).toBe(a.moonIndex === null ? `p${a.planetIndex}` : `m${a.planetIndex}:${a.moonIndex}`)
        checked++
      })
      expect(checked).toBeGreaterThan(0)
    })
  }

  test('around a moon, the parent is hit where the close-up drew it and not at its map position', () => {
    const base = planetRadiusPx(planet.radiusEarth)
    let chosen: { moon: number; zoom: number } | null = null
    for (let j = 0; j < planet.moons.length && chosen === null; j++) {
      const zoom = (100 * Z0) / moonBasePx(base, planet.moons[j].radiusEarth, planet.radiusEarth)
      const probe = stage(zoom, j)
      const sky = probe.scene.actors.find((a) => a.moonIndex === null)!
      const spot: Point = { x: 0, y: 0 }
      planetAnchorInto(spot, probe.camera.worldToScreenX(0), probe.camera.worldToScreenY(0), probe.camera.zoom, planet, TIME)
      if (Math.hypot(spot.x - sky.sx, spot.y - sky.sy) > sky.r * 1.05) {
        chosen = { moon: j, zoom }
      }
    }
    expect(chosen).not.toBeNull()
    const { camera, scene } = stage(chosen!.zoom, chosen!.moon)
    const parent = scene.actors.find((a) => a.moonIndex === null)!
    expect(bodyOf(pickWithClose(view, camera, parent.sx, parent.sy, TIME, SEED, 0, false, scene))).toBe(`p${planetIndex}`)
    const mapSpot: Point = { x: 0, y: 0 }
    planetAnchorInto(mapSpot, camera.worldToScreenX(0), camera.worldToScreenY(0), camera.zoom, planet, TIME)
    const apart = Math.hypot(mapSpot.x - parent.sx, mapSpot.y - parent.sy)
    expect(apart).toBeGreaterThan(parent.r)
    expect(bodyOf(pickTarget(view, camera, mapSpot.x, mapSpot.y, TIME, SEED, 0, false))).toBe(`p${planetIndex}`)
    expect(bodyOf(pickWithClose(view, camera, mapSpot.x, mapSpot.y, TIME, SEED, 0, false, scene))).not.toBe(`p${planetIndex}`)
    expect(bodyOf(pickTarget(view, camera, parent.sx, parent.sy, TIME, SEED, 0, false))).not.toBe(`p${planetIndex}`)
  })

  test('the host sun is hit where the close-up drew it, on the light side, and a planet on top of it wins', () => {
    const withSun = (zoom: number): { camera: Camera; scene: CloseScene } => {
      const probe = stage(zoom, null)
      const scene = buildCloseScene(new CloseRigs(), {
        starId: sysId,
        spec,
        starSeed: 1,
        planetIndex,
        moonIndex: -1,
        mass: 12,
        sunKind: 'star',
        zoom,
        time: TIME,
        viewW: VIEW_W,
        viewH: VIEW_H,
      })
      if (scene === null) {
        throw new Error('no close scene')
      }
      return { camera: probe.camera, scene }
    }
    const { camera, scene } = withSun(60 * Z0)
    const sun = scene.suns.find((s) => s.id === sysId)!
    expect(sun).toBeDefined()
    const focus = scene.actors.find((a) => a.moonIndex === null && a.planetIndex === planetIndex)!
    expect(Math.hypot(sun.x - focus.sx, sun.y - focus.sy)).toBeGreaterThan(focus.r)
    expect(bodyOf(pickWithClose(view, camera, sun.x, sun.y, TIME, SEED, 0, false, scene))).toBe('star0')
    expect(bodyOf(pickWithClose(view, camera, sun.x + 1, sun.y - 1, TIME, SEED, 0, false, scene))).toBe('star0')
    expect(bodyOf(pickWithClose(view, camera, focus.sx, focus.sy, TIME, SEED, 0, false, scene))).toBe(`p${planetIndex}`)
    expect(bodyOf(pickWithClose(view, camera, sun.x + 40, sun.y, TIME, SEED, 0, false, scene))).not.toBe('star0')
  })
})
