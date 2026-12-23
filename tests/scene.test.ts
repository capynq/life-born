import { describe, expect, test } from 'bun:test'
import { SIM } from '../src/config'
import { bangEpoch } from '../src/features/bang'
import { bangFeature, haloFeature } from './legacy-bang'
import { Camera } from '../src/render/camera'
import { SceneRenderer } from '../src/render/scene'
import { C, RAMP } from '../src/render/palette'
import { Region } from '../src/engine/region'
import { parseParams } from '../src/ui/params'

const WIDTH = 200
const HEIGHT = 120
const EMPTY_VIEW = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float64Array(0) }
const MAX_STEPS = 600

function centredCamera(): Camera {
  const camera = new Camera()
  camera.setView(WIDTH, HEIGHT)
  camera.zoom = 0.25
  camera.x = 0
  camera.y = 0
  return camera
}

describe('SceneRenderer', () => {
  test('singularity is drawn at the origin with a palette-only framebuffer', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    const camera = centredCamera()
    scene.draw(EMPTY_VIEW, camera, { epoch: 'singularity', time: 0, realTime: 0.3, showDarkMatter: false, singularity: { x: 100, y: 60, t: 0.3, hover: 0, toX: 0, toY: 0, gather: 0, calm: false } })

    expect(scene.fb.get(100, 60)).toBe(C.white)

    const bloomCentre = (15 * scene.bloom.width + 25) * 4
    expect(scene.bloom.rgba[bloomCentre]).toBeGreaterThan(0)

    for (let i = 0; i < scene.fb.pixels.length; i++) {
      expect(scene.fb.pixels[i]).toBeLessThan(49)
    }
  })

  test('a cosmos after the bang draws dust with palette indices only', () => {
    const region = new Region(2, { ...SIM }).install(haloFeature()).install(bangFeature)
    region.enqueue({ type: 'bang' })
    let steps = 0
    while (bangEpoch(region) !== 'cosmos' && steps < MAX_STEPS) {
      region.step()
      steps++
    }
    expect(bangEpoch(region)).toBe('cosmos')

    const scene = new SceneRenderer(WIDTH, HEIGHT, 2)
    scene.cloudLevel = 'off'
    scene.draw(region.bodies, centredCamera(), {
      epoch: 'cosmos',
      time: region.time,
      realTime: 0.3,
      showDarkMatter: false,
    })

    for (let i = 0; i < scene.fb.pixels.length; i++) {
      expect(scene.fb.pixels[i]).toBeLessThan(49)
    }

    let visible = 0
    for (let i = 0; i < scene.fb.pixels.length; i++) {
      const index = scene.fb.pixels[i]
      if (index !== C.void && (RAMP.dust as readonly number[]).includes(index)) {
        visible++
      }
    }
    expect(visible).toBeGreaterThanOrEqual(50)
  })

  test('at Normal the cosmos gas goes to the cloud layer, not palette pixels', () => {
    const region = new Region(2, { ...SIM }).install(haloFeature()).install(bangFeature)
    region.enqueue({ type: 'bang' })
    let steps = 0
    while (bangEpoch(region) !== 'cosmos' && steps < MAX_STEPS) {
      region.step()
      steps++
    }
    const scene = new SceneRenderer(WIDTH, HEIGHT, 2)
    scene.cloudLevel = 'normal'
    scene.draw(region.bodies, centredCamera(), {
      epoch: 'cosmos',
      time: region.time,
      realTime: 0.3,
      showDarkMatter: false,
    })
    expect(scene.clouds.active).toBe(true)
    let lit = 0
    for (let i = 0; i < scene.clouds.rgba.length; i += 4) {
      if (scene.clouds.rgba[i + 3] > 0) {
        lit++
      }
    }
    expect(lit).toBeGreaterThan(0)
  })

  test('the singularity is not drawn once the cosmos epoch begins', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 3)
    scene.draw(EMPTY_VIEW, centredCamera(), { epoch: 'cosmos', time: 0, realTime: 0.3, showDarkMatter: false })
    expect(scene.fb.get(100, 60)).not.toBe(C.white)
  })
})

describe('parseParams', () => {
  test('reads explicit seed, autobang and speed', () => {
    expect(parseParams('?seed=42&autobang=1&speed=4', () => 7)).toEqual({
      seed: 42,
      autobang: true,
      speed: 4,
      lab: null,
      debug: false,
    })
  })

  test('a bare autobang flag turns the bang on', () => {
    expect(parseParams('?seed=1&autobang&speed=20', () => 7).autobang).toBe(true)
  })

  test('autobang=0 and autobang=false leave the bang off', () => {
    expect(parseParams('?autobang=0', () => 7).autobang).toBe(false)
    expect(parseParams('?autobang=false', () => 7).autobang).toBe(false)
  })

  test('falls back to the random seed and clamps speed', () => {
    const params = parseParams('?seed=abc&speed=99', () => 7)
    expect(params.seed).toBe(7)
    expect(params.speed).toBe(64)
  })

  test('defaults when no parameters are given', () => {
    expect(parseParams('', () => 7)).toEqual({ seed: 7, autobang: false, speed: 1, lab: null, debug: false })
  })

  test('reads the lab parameter', () => {
    expect(parseParams('?lab=planets', () => 7).lab).toBe('planets')
  })
})
