import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloseRigs, buildCloseScene, type CloseScene } from '../src/render/closeScene'
import { Z0 } from '../src/render/closeup'
import { Framebuffer } from '../src/render/framebuffer'
import { MapHoles } from '../src/render/sceneHoles'
import { drawBodies, hostStarsOf } from '../src/render/sceneBodies'
import type { MemberYield } from '../src/render/memberYield'
import type { SceneState } from '../src/render/sceneState'
import type { SwarmStars } from '../src/render/swarmStars'
import { Kind } from '../src/sim/bodies'
import { generateSystem, starSystemSeed } from '../src/systems'

const SYS = 21
const W = 160
const H = 100

function planetScene(): CloseScene {
  return buildCloseScene(new CloseRigs(), {
    starId: 1,
    spec: generateSystem(SYS),
    starSeed: starSystemSeed(SYS, 1),
    planetIndex: 0,
    moonIndex: -1,
    mass: 12,
    zoom: Z0 * 1.2,
    time: 0,
    viewW: W,
    viewH: H,
    slots: { mask: 0, cut: 0, forming: 0 },
  })!
}

const zero = [0, 0]
const view = { count: 2, id: [1, 2], sysId: [SYS, SYS + 1], kind: [Kind.Star, Kind.Star], flags: zero, age: [1e4, 1e4], x: [0, 0.1], y: zero, vx: zero, vy: zero, radius: [0.4, 0.4], mass: [14, 14], life: zero, spin: zero, heat: zero, disk: zero, rot: zero, rotAge: zero, progenitor: zero }

function drawn(close: CloseScene | undefined, only?: readonly number[]): number {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = Z0 * 1.2
  const fb = new Framebuffer(W, H)
  const yields = { modeOf: () => 0, hidesRemnant: () => false, hidesLost: () => false, standsBack: () => false } as unknown as MemberYield
  const swarms = { drawn: new Map(), draw: () => false, drew: () => false, of: () => 0 } as unknown as SwarmStars
  drawBodies(fb, view as never, camera, { epoch: 'cosmos', time: 0, realTime: 0, close } as SceneState, 1, 0, 1, SYS, () => 0, new MapHoles(), yields, swarms, new Set(), only)
  return fb.pixels.reduce((n, p) => n + (p === fb.pixels[0] ? 0 : 1), 0)
}

describe('one host star on screen (LB-136)', () => {
  test('a world\'s close-up makes no sun of its own', () => {
    expect(planetScene().self).toBeUndefined()
  })

  test('the host is drawn once: alone ahead of the close scene, and left out of the pass after it', () => {
    const all = drawn(undefined)
    expect(hostStarsOf(planetScene())).toEqual([1])
    const host = drawn(planetScene(), hostStarsOf(planetScene()))
    const rest = drawn(planetScene())
    expect(host).toBeGreaterThan(0)
    expect(rest).toBeLessThan(all)
    expect(drawn(planetScene(), [2])).toBeGreaterThan(0)
    expect(drawn(planetScene(), [3])).toBe(0)
  })
})
