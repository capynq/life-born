import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CLOUD_FACTOR, CLOUD_SHIFT, CloudLayer } from '../src/render/cloudLayer'
import { composeRGBA } from '../src/render/compose'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { MEMORY_S } from '../src/render/effects'
import { SceneRenderer, type SceneState } from '../src/render/scene'
import type { BodyView } from '../src/render/view'
import { Kind } from '../src/sim/bodies'
import { isRockyDust } from '../src/features/rockyDust'

const WIDTH = 480
const HEIGHT = 320
const CLOSE_ZOOM = 3.7
const GALAXY_ZOOM = 0.5
const CLOSE_GRAIN_RADIUS = 0.5
const FILAMENT_GRAINS = 200
const FILAMENT_SPACING_PX = 2
const CLOUD_GRAINS = 4000
const CLOUD_BOX_PX = 200

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(WIDTH, HEIGHT)
  cam.zoom = zoom
  return cam
}

function gasIds(count: number, rocky: boolean): number[] {
  const out: number[] = []
  for (let n = 1; out.length < count; n++) {
    if (isRockyDust(n) === rocky) {
      out.push(n)
    }
  }
  return out
}

function filament(zoom: number, radius: number, rocky = false): { view: BodyView; screenX: number[] } {
  const ids = gasIds(FILAMENT_GRAINS, rocky)
  const x: number[] = []
  const y: number[] = []
  const screenX: number[] = []
  for (let i = 0; i < FILAMENT_GRAINS; i++) {
    const px = (i - FILAMENT_GRAINS / 2) * FILAMENT_SPACING_PX
    x.push(px / zoom)
    y.push(0)
    screenX.push(WIDTH / 2 + px)
  }
  return {
    view: { count: FILAMENT_GRAINS, kind: ids.map(() => Kind.Dust), x, y, radius: ids.map(() => radius), id: ids },
    screenX,
  }
}

function scatteredCloud(zoom: number, count: number, box: number, radius: number): BodyView {
  const ids = gasIds(count, false)
  const x: number[] = []
  const y: number[] = []
  let seed = 12345
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff
    return seed / 0x7fffffff
  }
  for (let i = 0; i < count; i++) {
    x.push((rnd() - 0.5) * (box / zoom))
    y.push((rnd() - 0.5) * (box / zoom))
  }
  return { count, kind: ids.map(() => Kind.Dust), x, y, radius: ids.map(() => radius), id: ids }
}

function state(extra: Partial<SceneState> = {}): SceneState {
  return { epoch: 'cosmos', time: 0, realTime: 0.3, showDarkMatter: false, simTime: 0, ...extra }
}

function alphaAt(scene: SceneRenderer, px: number, py: number): number {
  const c = scene.clouds
  const cx = Math.floor(px / 4)
  const cy = Math.floor(py / 4)
  return c.rgba[(cy * c.width + cx) * 4 + 3] / 255
}

function meanAlpha(rgba: Uint8ClampedArray): number {
  let sum = 0
  for (let i = 3; i < rgba.length; i += 4) {
    sum += rgba[i]
  }
  return sum / (rgba.length / 4) / 255
}

describe('gas haze is visible at Normal', () => {
  test('a synthetic filament of 200 gas grains at close zoom gives Normal alpha >= 0.15 along it', () => {
    const { view, screenX } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.draw(view, camera(CLOSE_ZOOM), state())
    let peak = 0
    for (const sx of screenX) {
      peak = Math.max(peak, alphaAt(scene, Math.round(sx), HEIGHT / 2))
    }
    expect(peak).toBeGreaterThanOrEqual(0.15)
    expect(peak).toBeLessThanOrEqual(0.35 + 1e-6)
  })

  test('the same at galaxy zoom gives region mean alpha >= 0.08', () => {
    const view = scatteredCloud(GALAXY_ZOOM, CLOUD_GRAINS, CLOUD_BOX_PX, 0.05)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.draw(view, camera(GALAXY_ZOOM), state())
    const inset = 10
    const x0 = (WIDTH - CLOUD_BOX_PX) / 2 + inset
    const y0 = (HEIGHT - CLOUD_BOX_PX) / 2 + inset
    let sum = 0
    let n = 0
    for (let py = y0; py < y0 + CLOUD_BOX_PX - 2 * inset; py += 2) {
      for (let px = x0; px < x0 + CLOUD_BOX_PX - 2 * inset; px += 2) {
        sum += alphaAt(scene, px, py)
        n++
      }
    }
    expect(sum / n).toBeGreaterThanOrEqual(0.08)
  })

  test('empty space stays near zero', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.draw({ count: 0, kind: [], x: [], y: [], radius: [] }, camera(GALAXY_ZOOM), state())
    expect(meanAlpha(scene.clouds.rgba)).toBeLessThan(0.001)
  })

  test('Vivid > Normal > Low on the same close-zoom frame', () => {
    const { view, screenX } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS)
    const peakAt = (level: 'low' | 'normal' | 'vivid'): number => {
      const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
      scene.cloudLevel = level
      scene.draw(view, camera(CLOSE_ZOOM), state())
      let peak = 0
      for (const sx of screenX) {
        peak = Math.max(peak, alphaAt(scene, Math.round(sx), HEIGHT / 2))
      }
      return peak
    }
    const low = peakAt('low')
    const normal = peakAt('normal')
    const vivid = peakAt('vivid')
    expect(vivid).toBeGreaterThan(normal)
    expect(normal).toBeGreaterThan(low)
  })
})

describe('gas haze does not depend on pause', () => {
  test('paused and running produce the same haze for the same gas frame', () => {
    const { view } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS)
    const cam = camera(CLOSE_ZOOM)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.draw(view, cam, state({ realTime: 0.5, simTime: 10 }))
    const running = Buffer.from(scene.clouds.rgba)
    scene.draw(view, cam, state({ realTime: 4.5, simTime: 10 }))
    const paused = Buffer.from(scene.clouds.rgba)
    expect(paused.equals(running)).toBe(true)
  })

  test('a memory holds its haze while paused and does not fade with wall time', () => {
    const cam = camera(GALAXY_ZOOM)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.effects.add({ kind: 'nursery', x: 0, y: 0, born: 0, duration: MEMORY_S })
    const empty: BodyView = { count: 0, kind: [], x: [], y: [], radius: [] }
    for (let i = 0; i <= 10; i++) {
      scene.draw(empty, cam, state({ realTime: i / 10, simTime: i / 10 }))
    }
    scene.draw(empty, cam, state({ realTime: 2.5, simTime: 1 }))
    const early = Buffer.from(scene.clouds.rgba)
    scene.draw(empty, cam, state({ realTime: 6, simTime: 1 }))
    expect(meanAlpha(scene.clouds.rgba)).toBeGreaterThan(0)
    expect(Buffer.from(scene.clouds.rgba).equals(early)).toBe(true)
  })
})

describe('gas drawing by setting', () => {
  test('Off draws the old sprites, and Normal draws none for gas', () => {
    const { view } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS)
    const empty: BodyView = { count: 0, kind: [], x: [], y: [], radius: [] }
    const cam = camera(CLOSE_ZOOM)

    const offGas = new SceneRenderer(WIDTH, HEIGHT, 1)
    offGas.cloudLevel = 'off'
    offGas.draw(view, cam, state())
    const offBare = new SceneRenderer(WIDTH, HEIGHT, 1)
    offBare.cloudLevel = 'off'
    offBare.draw(empty, cam, state())
    let differs = 0
    for (let i = 0; i < offGas.fb.pixels.length; i++) {
      if (offGas.fb.pixels[i] !== offBare.fb.pixels[i]) {
        differs++
      }
    }
    expect(differs).toBeGreaterThan(0)

    const normalGas = new SceneRenderer(WIDTH, HEIGHT, 1)
    normalGas.cloudLevel = 'normal'
    normalGas.draw(view, cam, state())
    const normalBare = new SceneRenderer(WIDTH, HEIGHT, 1)
    normalBare.cloudLevel = 'normal'
    normalBare.draw(empty, cam, state())
    let normalDiffers = 0
    for (let i = 0; i < normalGas.fb.pixels.length; i++) {
      if (normalGas.fb.pixels[i] !== normalBare.fb.pixels[i]) {
        normalDiffers++
      }
    }
    expect(normalDiffers).toBe(0)
    expect(meanAlpha(normalGas.clouds.rgba)).toBeGreaterThan(0)
  })

  test('large rocky dust at close zoom deposits dark absorption, not sprites', () => {
    const { view } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS, true)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'normal'
    scene.draw(view, camera(CLOSE_ZOOM), state())
    const rocky = scene.clouds.shade
    let colour = 0
    let alpha = 0
    for (let i = 0; i < rocky.length; i += 4) {
      colour = Math.max(colour, rocky[i], rocky[i + 1], rocky[i + 2])
      alpha = Math.max(alpha, rocky[i + 3])
    }
    expect(colour).toBe(0)
    expect(alpha).toBeGreaterThan(0)
  })

  test('the layer reports no gas in the cloud plane at Off', () => {
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.setLevel('off')
    layer.clear()
    layer.finish()
    expect(layer.active).toBe(false)
  })
})

describe('emission and absorption planes', () => {
  function layerWith(deposit: (layer: CloudLayer) => void): CloudLayer {
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.setLevel('normal')
    layer.clear()
    deposit(layer)
    layer.finish()
    return layer
  }

  test('a bright star pixel under Normal emission haze keeps every channel >= its original value', () => {
    const starX = 240
    const starY = 160
    const fb = new Framebuffer(WIDTH, HEIGHT)
    fb.set(starX, starY, C.starYellow)
    const layer = layerWith((l) => {
      l.depositBlob(starX / CLOUD_FACTOR, starY / CLOUD_FACTOR, 3, 0.62, 0.6, 0.98, 4)
    })
    const cell = (starY >> CLOUD_SHIFT) * layer.width + (starX >> CLOUD_SHIFT)
    expect(layer.rgba[cell * 4 + 3]).toBeGreaterThan(0)
    const out = composeRGBA(fb, null, 1, layer)
    const o = (starY * WIDTH + starX) * 4
    for (let k = 0; k < 3; k++) {
      expect(out[o + k]).toBeGreaterThanOrEqual(PALETTE_RGB[C.starYellow * 3 + k])
    }
  })

  test('emission lifts dark sky and never darkens it', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    fb.clear(C.void)
    const layer = layerWith((l) => {
      l.depositBlob(40, 40, 3, 0.62, 0.6, 0.98, 4)
    })
    const base = composeRGBA(fb, null, 1, null)
    const out = composeRGBA(fb, null, 1, layer)
    let lifted = 0
    for (let i = 0; i < out.length; i += 4) {
      for (let k = 0; k < 3; k++) {
        expect(out[i + k]).toBeGreaterThanOrEqual(base[i + k])
      }
      if (out[i + 2] > base[i + 2]) {
        lifted++
      }
    }
    expect(lifted).toBeGreaterThan(0)
  })

  test('absorption still darkens a bright pixel', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    fb.set(240, 160, C.starYellow)
    const layer = layerWith((l) => {
      l.depositAbsorbBlob(240 / CLOUD_FACTOR, 160 / CLOUD_FACTOR, 3, 4)
    })
    const out = composeRGBA(fb, null, 1, layer)
    const o = (160 * WIDTH + 240) * 4
    expect(out[o]).toBeLessThan(PALETTE_RGB[C.starYellow * 3])
    expect(out[o + 1]).toBeLessThan(PALETTE_RGB[C.starYellow * 3 + 1])
  })

  test('Off leaves the scene untouched and composes as with no layer', () => {
    const { view } = filament(CLOSE_ZOOM, CLOSE_GRAIN_RADIUS)
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'off'
    scene.draw(view, camera(CLOSE_ZOOM), state())
    expect(scene.activeClouds()).toBeNull()
    expect(scene.clouds.hasEmission).toBe(false)
    expect(scene.clouds.hasAbsorb).toBe(false)
    expect(scene.clouds.width).toBe(0)
    const plain = composeRGBA(scene.fb, null, 1, null)
    const withOff = composeRGBA(scene.fb, null, 1, scene.activeClouds())
    expect(Buffer.from(withOff).equals(Buffer.from(plain))).toBe(true)
  })
})
