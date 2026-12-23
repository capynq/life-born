import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Flag, Kind } from '../src/sim/bodies'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { SceneRenderer } from '../src/render/scene'
import { emptyScene } from '../src/render/territoryScene'
import { CloseStar } from '../src/render/closeStar'
import { starSurfaceLook } from '../src/render/closeStarLook'
import { Framebuffer } from '../src/render/framebuffer'
import { renderStar, starLook } from '../src/ui/starPortrait'
import { civKeyOf } from '../src/surface/civLook'
import { STAGE } from '../src/systems/civ/config'

/* Scenes with no swarm and no home ring draw byte for byte as they did before the W5 megastructure drawing: these pins were taken on the tree before it. */
const W = 480
const H = 300

function fnv(bytes: ArrayLike<number>): number {
  let h = 2166136261
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i] & 255
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

const view = {
  count: 3,
  kind: new Uint8Array([Kind.Star, Kind.Star, Kind.Star]),
  x: new Float64Array([0, 2.2, -2]),
  y: new Float64Array([0, 1, -1.2]),
  radius: new Float64Array([0.4, 0.6, 0.4]),
  mass: new Float64Array([12, 30, 20]),
  id: new Float64Array([101, 202, 303]),
  flags: new Uint8Array([0, Flag.Giant, 0]),
  sysId: new Float64Array([101, 202, 303]),
  pairStage: new Uint8Array([0, 0, 1]),
  pairMassA: new Float64Array([0, 0, 12]),
  pairMassB: new Float64Array([0, 0, 8]),
  pairSep: new Float64Array([0, 0, 0.4]),
}

function systemScene(civ: boolean, at: number): number {
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = (SYSTEM_FADE_TO_PX * 1.2) / ART_SCALE
  scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: at, systemTime: at, showDarkMatter: false, ...(civ ? { civ: emptyScene() } : {}) })
  return fnv(scene.fb.pixels)
}

describe('no swarm, no ring: drawn as before', () => {
  test('the system view (a single, a giant and a pair host)', () => {
    expect([systemScene(false, 3), systemScene(true, 3), systemScene(true, 7.5)]).toEqual([533262269, 533262269, 1144631776])
  })

  test('the star close-up disc', () => {
    const fb = new Framebuffer(160, 160)
    const star = new CloseStar()
    const look = starSurfaceLook({ id: 101, mass: 12, giant: false, omega: 0.2 })
    for (let k = 0; k < 600; k++) {
      star.step(look)
    }
    star.draw(fb, 80, 80, 60, look, { phase: 0.7, time: 0 })
    expect(fnv(fb.pixels)).toBe(3560904336)
  })

  test('the card portrait of a star and a giant', () => {
    const px = new Uint8ClampedArray(64 * 64 * 4)
    renderStar(starLook(Kind.Star, 0, 12), px, 64)
    const a = fnv(px)
    renderStar(starLook(Kind.Star, Flag.Giant, 30), px, 64)
    expect([a, fnv(px)]).toEqual([4093710308, 1100410898])
  })

  test('a home look with no ring keeps its paint key', () => {
    const look = { stage: STAGE.starfaring, hue: 3, cover: 0.4, mode: 0, ice: false, colony: false }
    expect([civKeyOf(look), civKeyOf({ ...look, stage: STAGE.inward, hue: 6 })]).toEqual([15537, 19521])
  })
})
