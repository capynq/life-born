import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloseRigs, buildCloseScene } from '../src/render/closeScene'
import { Z0, bodyRadiusPx } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { pickTarget, planetHitReachPx, type PickView } from '../src/render/pick'
import { drawSystemFront } from '../src/render/planetSystem'
import { planetAnchorInto, planetRadiusPx } from '../src/render/planets'
import { drawnPlanetPx } from '../src/render/planetSize'
import { GROW, HOLD_END_ZOOM } from '../src/render/planetSize.constants'
import type { SystemTag, TagDisc } from '../src/render/systemTag'
import { roomPx } from '../src/render/swarmSize'
import { CAGE_PX, ROOM_GAP_PX } from '../src/render/swarmSize.constants'
import { Kind } from '../src/sim/bodies'
import { drawnOffsetInto, drawnOrbitRadius, starLight, systemOfStar, type PlanetSpec, type SystemSpec } from '../src/systems'

const SEED = 1
const SYSTEMS = 300
const TAU = 2 * Math.PI
const ZOOMS = [30, 60, 90, 130, 170, 220, 300, 379, 400, 480, 590]

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(480, 300)
  camera.place(0, 0, zoom)
  return camera
}

function* systems(): Generator<SystemSpec> {
  for (let id = 1; id <= SYSTEMS; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length > 0) {
      yield spec
    }
  }
}

function pathOf(p: PlanetSpec, steps: number): { x: number; y: number }[] {
  const at = { dx: 0, dy: 0 }
  return Array.from({ length: steps }, (_, k) => {
    drawnOffsetInto(at, p.x, p.e, p.omega, (TAU * k) / steps, 1, 0)
    return { x: at.dx, y: at.dy }
  })
}

describe('the size a planet is drawn at on the map', () => {
  test('is half again as large while there is room, and never smaller than its own size at the zoom', () => {
    let whole = 0
    let count = 0
    for (const spec of systems()) {
      for (const p of spec.planets) {
        for (const zoom of ZOOMS) {
          const own = bodyRadiusPx(planetRadiusPx(p.radiusEarth), zoom)
          const share = drawnPlanetPx(spec, p, zoom) / planetRadiusPx(p.radiusEarth)
          expect(drawnPlanetPx(spec, p, zoom)).toBeGreaterThanOrEqual(own - 1e-9)
          expect(share).toBeLessThanOrEqual(GROW + 1e-9)
          whole += zoom === 130 && share > GROW - 0.01 ? 1 : 0
          count += zoom === 130 ? 1 : 0
        }
      }
    }
    expect(whole).toBeGreaterThan(count * 0.25)
  })

  test('never falls as the zoom rises, from far out to past the handover, and has no step', () => {
    for (const seed of [1, 2, 3]) {
      for (let id = 1; id <= 200; id++) {
        const spec = systemOfStar(seed, id)
        const last = spec.planets.map((p) => drawnPlanetPx(spec, p, 20))
        for (let zoom = 20; zoom < 2.5 * Z0; zoom *= 1.005) {
          spec.planets.forEach((p, i) => {
            const now = drawnPlanetPx(spec, p, zoom)
            expect(now).toBeGreaterThanOrEqual(last[i] - 1e-9)
            expect(now - last[i]).toBeLessThan(1)
            last[i] = now
          })
        }
      }
    }
  })

  test('holds still with room to spare until its own growth has caught up, then is the close-up\'s own', () => {
    let held = 0
    for (const spec of systems()) {
      for (const p of spec.planets) {
        const base = planetRadiusPx(p.radiusEarth)
        if (drawnPlanetPx(spec, p, 130) > GROW * base - 1e-9) {
          held++
          for (const zoom of [270, 392, Z0, 1.2 * Z0, HOLD_END_ZOOM * 0.999]) {
            expect(drawnPlanetPx(spec, p, zoom)).toBeCloseTo(GROW * base, 9)
          }
        }
        for (const zoom of [HOLD_END_ZOOM, 2 * Z0, 5 * Z0]) {
          expect(drawnPlanetPx(spec, p, zoom)).toBeCloseTo(bodyRadiusPx(base, zoom), 9)
        }
      }
    }
    expect(held).toBeGreaterThan(100)
  })

  test('keeps the order of the worlds\' real sizes', () => {
    for (const spec of systems()) {
      for (const zoom of ZOOMS) {
        for (const p of spec.planets) {
          for (const q of spec.planets) {
            if (p.radiusEarth > q.radiusEarth) {
              expect(drawnPlanetPx(spec, p, zoom)).toBeGreaterThanOrEqual(drawnPlanetPx(spec, q, zoom))
            }
          }
        }
      }
    }
  })

  test('a planet that has grown keeps clear of every neighbour\'s path and of the smallest plates', () => {
    let grown = 0
    for (let id = 1; id <= 60; id++) {
      const spec = systemOfStar(SEED, id)
      const paths = spec.planets.map((p) => pathOf(p, 240))
      const zoom = cameraAt(1).systemFrameZoom(spec)
      spec.planets.forEach((p, i) => {
        const r = drawnPlanetPx(spec, p, zoom)
        if (r <= planetRadiusPx(p.radiusEarth) + 1e-9) {
          return
        }
        grown++
        for (const at of pathOf(p, 24)) {
          paths.forEach((path, j) => {
            if (j !== i) {
              expect(Math.min(...path.map((q) => Math.hypot(q.x - at.x, q.y - at.y))) * zoom).toBeGreaterThan(r)
            }
          })
        }
        expect(drawnOrbitRadius(p.x * (1 - p.e)) * zoom - r).toBeGreaterThanOrEqual(CAGE_PX[0] + ROOM_GAP_PX - 1e-9)
      })
    }
    expect(grown).toBeGreaterThan(20)
  })

  test('is the same whether or not other worlds of its system are shown', () => {
    const spec = [...systems()].find((s) => s.planets.length > 4)!
    const discs: TagDisc[] = []
    const shown = { ...spec, planets: spec.planets.slice(1, 3) }
    drawSystemFront(new Framebuffer(480, 300), 240, 150, 120, shown, starLight(12), 0, 1, { emissive: false, names: [], discs, visibility: null, gapSpec: spec })
    expect(discs.length).toBe(2)
    discs.forEach((disc, k) => expect(disc.r).toBeGreaterThanOrEqual(drawnPlanetPx(spec, shown.planets[k], 120)))
  })
})

describe('what goes by the drawn size', () => {
  test('the close-up draws a world at the size the map does, also in a glide that starts or ends below Z0', () => {
    let grown = 0
    for (const id of [3, 11, 34, 58]) {
      const spec = systemOfStar(SEED, id)
      const rigs = new CloseRigs()
      spec.planets.forEach((p, planetIndex) => {
        let last = 0
        for (let zoom = 100; zoom < 2.5 * Z0; zoom *= 1.05) {
          const slots = { mask: 0, cut: 0, forming: 0 }
          const scene = buildCloseScene(rigs, { starId: 1, spec, starSeed: 1, planetIndex, moonIndex: -1, mass: 12, zoom, time: 0, viewW: 480, viewH: 300, slots })!
          for (const a of scene.actors.filter((actor) => actor.moonIndex === null)) {
            expect(a.r).toBe(drawnPlanetPx(spec, spec.planets[a.planetIndex!], zoom))
          }
          const { r } = scene.actors.find((a) => a.planetIndex === planetIndex && a.moonIndex === null)!
          grown += zoom < Z0 && r > planetRadiusPx(p.radiusEarth) * 1.4 ? 1 : 0
          expect(r).toBeGreaterThanOrEqual(last - 1e-9)
          last = r
        }
      })
    }
    expect(grown).toBeGreaterThan(20)
  })

  const grownWorld = (): { id: number; spec: SystemSpec; p: PlanetSpec; r: number; zoom: number } => {
    for (let id = 1; id < 2000; id++) {
      const spec = systemOfStar(SEED, id)
      const p = spec.planets[spec.planets.length - 1]
      if (p !== undefined && spec.planets.length > 2 && p.moons.length === 0) {
        const r = drawnPlanetPx(spec, p, 130)
        if (r > 4 && r > 1.4 * planetRadiusPx(p.radiusEarth)) {
          return { id, spec, p, r, zoom: 130 }
        }
      }
    }
    throw new Error('no grown world')
  }

  test('the pointer, the tags and the room for plates', () => {
    const { id, spec, p, r, zoom } = grownWorld()
    const view: PickView = { count: 1, id: Uint32Array.of(id), kind: Uint8Array.of(Kind.Star), x: Float32Array.of(0), y: Float32Array.of(0), radius: Float32Array.of(0.05) }
    const cam = cameraAt(zoom)
    const at = planetAnchorInto({ x: 0, y: 0 }, cam.worldToScreenX(0), cam.worldToScreenY(0), zoom, p, 0)
    const reach = planetHitReachPx(r, false)
    expect(reach).toBeGreaterThan(planetHitReachPx(planetRadiusPx(p.radiusEarth), false))
    const away = Math.atan2(at.y - cam.worldToScreenY(0), at.x - cam.worldToScreenX(0))
    expect(pickTarget(view, cam, at.x + Math.cos(away) * (reach - 0.05), at.y + Math.sin(away) * (reach - 0.05), 0, SEED, 0)).toMatchObject({ kind: 'planet', planetIndex: p.index })
    const names: SystemTag[] = []
    drawSystemFront(new Framebuffer(480, 300), 240, 150, zoom, spec, starLight(12), 0, 1, { emissive: false, names, discs: [], visibility: null })
    expect(names[p.index].r).toBeGreaterThanOrEqual(r)
    const inner = Math.min(...spec.planets.map((q) => drawnOrbitRadius(q.x * (1 - q.e)) * zoom - drawnPlanetPx(spec, q, zoom)))
    expect(roomPx(spec, zoom)).toBeCloseTo(inner - ROOM_GAP_PX, 9)
  })
})
