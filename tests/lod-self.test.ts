import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { CloseRigs } from '../src/render/closeScene'
import { Z0, wheelHandoff, type CloseBody } from '../src/render/closeup'
import { buildSelfScene } from '../src/render/closeSelfBuild'
import type { SelfFocus } from '../src/render/closeSelfTypes'
import { DETAIL_CAP, LAYER_NEIGHBOUR, LOD_TABLES } from '../src/render/lod'
import { pickWithClose, type PickView } from '../src/render/pick'
import { generateSystem, starSystemSeed } from '../src/systems'

const SYS = 21
const STAR = 1

const focus: SelfFocus = {
  kind: 'star', id: STAR, mass: 12, age: 100, giant: false, protostar: false, omega: 1, periodS: 6, pulsar: false, beam: 0, lambda: 0, jet: false, wind: false, axis: 0, disc: null, companion: null, rogue: null,
}

function starScene(zoom: number, view: number, withSystem = true) {
  const spec = generateSystem(SYS)
  const system = { starId: STAR, spec, starSeed: starSystemSeed(SYS, STAR), planetIndex: -1, moonIndex: -1, mass: 12, zoom, time: 0, viewW: view, viewH: view, slots: { mask: 0, cut: 0, forming: 0 } }
  return buildSelfScene({ focus, starId: STAR, zoom, viewW: view, viewH: view, shiftX: 0, shiftY: 0, realTime: 0, time: 0, rigs: {} as never, globes: new CloseRigs(), viewLon: 0, system: withSystem ? system : undefined })
}

describe('one level-of-detail rule around a body seen up close', () => {
  test('deep on a star, its worlds past the detail size are drawn around it, the star first in the cap, and the map skips them', () => {
    const scene = starScene(Z0 * 12, 100000)
    const planets = scene.actors.filter((a) => a.moonIndex === null)
    expect(planets.length).toBeGreaterThan(0)
    expect(planets.length).toBeLessThanOrEqual(DETAIL_CAP - 1)
    expect(scene.actors.filter((a) => a.tier === 'detail').length).toBeLessThanOrEqual(DETAIL_CAP - 1)
    for (const p of planets) {
      expect(p.layer).toBe(LAYER_NEIGHBOUR)
      expect(p.r).toBeGreaterThanOrEqual(LOD_TABLES.planet.detail)
      expect(((scene.drawnPlanets ?? 0) >>> p.planetIndex) & 1).toBe(1)
    }
  })

  test('at Z0 the worlds are still map discs, and a body without a system draws none', () => {
    expect(starScene(Z0, 100000).actors).toEqual([])
    expect(starScene(Z0 * 12, 100000, false).actors).toEqual([])
    expect(starScene(Z0 * 12, 100000, false).drawnPlanets).toBe(0)
  })

  test('a world drawn over the star takes the click; the star keeps the rest of its disc', () => {
    const scene = starScene(Z0 * 12, 100000)
    const view: PickView = { count: 1, id: [STAR], kind: [Kind.Star], x: [0], y: [0], radius: [1], sysId: [SYS], sysMask: [0], sysCut: [0] }
    const camera = new Camera()
    const world = { ...scene.actors[0], sx: scene.self!.cx + 1, sy: scene.self!.cy }
    const close = { ...scene, actors: [world] }
    const hit = pickWithClose(view, camera, world.sx, world.sy, 0, 1, 0, false, close)
    expect(hit?.kind).toBe('planet')
    const far = pickWithClose(view, camera, scene.self!.cx - world.r - 3, scene.self!.cy, 0, 1, 0, false, { ...close, self: { ...scene.self!, r: world.r * 4 } })
    expect(far?.kind).toBe('body')
  })
})

describe('the wheel hands the subject over deep in', () => {
  const star: CloseBody = { starId: 4, planetIndex: null, moonIndex: null }
  const planet: CloseBody = { starId: 4, planetIndex: 1, moonIndex: null }
  const room = () => 20000

  test('a wheel in past Z0 over another body hands it the subject', () => {
    expect(wheelHandoff({ factor: 1.25, zoom: 3000, pointed: planet, current: star, roomOf: room })).toBe(true)
  })

  test('not over the subject itself, empty space, on the way out, below Z0, or past the body’s own end size', () => {
    expect(wheelHandoff({ factor: 1.25, zoom: 3000, pointed: { ...star }, current: star, roomOf: room })).toBe(false)
    expect(wheelHandoff({ factor: 1.25, zoom: 3000, pointed: null, current: star, roomOf: room })).toBe(false)
    expect(wheelHandoff({ factor: 0.8, zoom: 3000, pointed: planet, current: star, roomOf: room })).toBe(false)
    expect(wheelHandoff({ factor: 1.25, zoom: Z0, pointed: planet, current: star, roomOf: room })).toBe(false)
    expect(wheelHandoff({ factor: 1.25, zoom: 3000, pointed: planet, current: star, roomOf: () => 2000 })).toBe(false)
  })
})
