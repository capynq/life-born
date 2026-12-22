import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { composeRGBA } from '../src/render/compose'
import { Effects, MEMORY_S, memoryEnvelope } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C, PALETTE_RGB } from '../src/render/palette'
import { DarkMatterLayer, DustLayer } from '../src/render/dust'
import { SceneRenderer } from '../src/render/scene'
import type { BodyView } from '../src/render/view'
import { Kind } from '../src/sim/bodies'
import { isRockyDust } from '../src/features/rockyDust'

const WIDTH = 480
const HEIGHT = 320

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(WIDTH, HEIGHT)
  cam.zoom = zoom
  return cam
}

function haze(layer: CloudLayer): Uint8ClampedArray {
  return layer.rgba
}

function maxRGB(rgba: Uint8ClampedArray): number {
  let m = 0
  for (let i = 0; i < rgba.length; i += 4) {
    m = Math.max(m, rgba[i], rgba[i + 1], rgba[i + 2])
  }
  return m
}

function maxAlpha(rgba: Uint8ClampedArray): number {
  let m = 0
  for (let i = 3; i < rgba.length; i += 4) {
    m = Math.max(m, rgba[i])
  }
  return m
}

function drawNebulaLayer(layer: CloudLayer, zoom: number, fb: Framebuffer): void {
  const fx = new Effects()
  fx.add({ kind: 'nebula', x: 0, y: 0, born: 0, duration: MEMORY_S, radius: 90, ramp: 'magenta', seed: 11 })
  layer.ensure(fb.width, fb.height)
  layer.clear()
  layer.setLevel('vivid')
  fx.draw(fb, camera(zoom), 0.5, 1, layer)
  layer.finish()
}

describe('cloud layer haze', () => {
  test('haze never hides a star: max alpha at Vivid is at most 0.55', () => {
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.setLevel('vivid')
    for (let y = 0; y < layer.height; y++) {
      for (let x = 0; x < layer.width; x++) {
        layer.depositGlow(x, y, 1, 0.5, 0.8, 50)
      }
    }
    layer.finish()
    expect(maxAlpha(haze(layer))).toBeLessThanOrEqual(Math.round(0.55 * 255))
    expect(maxAlpha(haze(layer))).toBeGreaterThan(Math.round(0.4 * 255))
  })

  test('the Low and Normal caps sit below Vivid', () => {
    const peak = (level: 'low' | 'normal'): number => {
      const layer = new CloudLayer()
      layer.ensure(WIDTH, HEIGHT)
      layer.setLevel(level)
      for (let y = 0; y < layer.height; y++) {
        for (let x = 0; x < layer.width; x++) {
          layer.depositGlow(x, y, 1, 1, 1, 50)
        }
      }
      layer.finish()
      return maxAlpha(haze(layer))
    }
    expect(peak('low')).toBeLessThanOrEqual(Math.round(0.2 * 255))
    expect(peak('normal')).toBeLessThanOrEqual(Math.round(0.35 * 255))
    expect(peak('normal')).toBeLessThan(peak('low') * 2)
  })

  test('blur leaves no hard dot pattern', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const layer = new CloudLayer()
    drawNebulaLayer(layer, 1, fb)
    const peak = maxAlpha(haze(layer))
    expect(peak).toBeGreaterThan(0)
    let worst = 0
    for (let y = 0; y < layer.height; y++) {
      for (let x = 0; x + 1 < layer.width; x++) {
        const a = haze(layer)[(y * layer.width + x) * 4 + 3]
        const b = haze(layer)[(y * layer.width + x + 1) * 4 + 3]
        worst = Math.max(worst, Math.abs(a - b))
      }
    }
    expect(worst).toBeLessThanOrEqual(peak * 0.25)
  })
})

describe('cloud layer and the dithered path', () => {
  test('off keeps the dithered path', () => {
    const cam = camera(1)
    const plain = new Framebuffer(WIDTH, HEIGHT)
    const explicit = new Framebuffer(WIDTH, HEIGHT)
    const fx = new Effects()
    fx.add({ kind: 'nebula', x: 0, y: 0, born: 0, duration: 60, radius: 90, ramp: 'magenta', seed: 11 })
    fx.draw(plain, cam, 0.5)
    fx.draw(explicit, cam, 0.5, 1, null)
    expect(Buffer.from(explicit.pixels).equals(Buffer.from(plain.pixels))).toBe(true)
    let lit = 0
    for (let i = 0; i < plain.pixels.length; i++) {
      if (plain.pixels[i] !== 0) {
        lit++
      }
    }
    expect(lit).toBeGreaterThan(0)
  })

  test('the cloud path writes no palette pixels for a nebula', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const layer = new CloudLayer()
    drawNebulaLayer(layer, 1, fb)
    expect(layer.active).toBe(true)
    let lit = 0
    for (let i = 0; i < fb.pixels.length; i++) {
      if (fb.pixels[i] !== 0) {
        lit++
      }
    }
    expect(lit).toBe(0)
  })

  function grains(rocky: boolean, count: number): BodyView {
    const x: number[] = []
    const y: number[] = []
    const radius: number[] = []
    const kind: number[] = []
    const id: number[] = []
    for (let n = 1; x.length < count; n++) {
      if (isRockyDust(n) !== rocky) {
        continue
      }
      x.push(20 + (x.length % 16))
      y.push(20 + Math.floor(x.length / 16))
      radius.push(0.2)
      kind.push(Kind.Dust)
      id.push(n)
    }
    return { count, kind, x, y, radius, id }
  }

  test('gas deposits into the layer and leaves the dithered pixels alone', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.clear()
    new DustLayer().draw(fb, grains(false, 200), camera(1), undefined, layer)
    layer.finish()
    expect(layer.active).toBe(true)
    expect(fb.pixels.every((v) => v === 0)).toBe(true)
    expect(maxAlpha(layer.rgba)).toBeGreaterThan(0)
    expect(maxRGB(layer.rgba)).toBeGreaterThan(0)
  })

  test('rocky dust deposits absorption only', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.clear()
    new DustLayer(true).draw(fb, grains(true, 200), camera(1), undefined, layer)
    layer.finish()
    expect(fb.pixels.every((v) => v === 0)).toBe(true)
    expect(maxAlpha(layer.shade)).toBeGreaterThan(0)
    expect(maxRGB(layer.rgba)).toBe(0)
  })

  test('dark matter keeps the dithered path even with a layer', () => {
    const fb = new Framebuffer(WIDTH, HEIGHT)
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.clear()
    const bodies: BodyView = { count: 1, kind: [Kind.DarkMatter], x: [40], y: [40], radius: [0.2] }
    new DarkMatterLayer().draw(fb, bodies, camera(1), undefined, layer)
    expect(layer.active).toBe(false)
  })

  test('the Off setting hands the scene no layer to present', () => {
    const scene = new SceneRenderer(WIDTH, HEIGHT, 1)
    scene.cloudLevel = 'off'
    expect(scene.activeClouds()).toBeNull()
    scene.cloudLevel = 'normal'
    expect(scene.activeClouds()).toBe(scene.clouds)
  })
})

describe('memories', () => {
  test('a nursery memory fades out within 8 s', () => {
    expect(memoryEnvelope(0, MEMORY_S)).toBe(0)
    expect(memoryEnvelope(1.5, MEMORY_S)).toBeCloseTo(1, 5)
    expect(memoryEnvelope(8, MEMORY_S)).toBe(0)
    expect(memoryEnvelope(8, 9)).toBeLessThan(0.02)
    const fx = new Effects()
    fx.add({ kind: 'nursery', x: 10, y: 10, born: 0, duration: MEMORY_S })
    expect(fx.memories.length).toBe(1)
    fx.update(8)
    expect(fx.memories.length).toBe(0)
    expect(fx.list.length).toBe(0)
  })

  test('a memory is not in the effect list and draws nothing without a layer', () => {
    const fx = new Effects()
    fx.add({ kind: 'nursery', x: 10, y: 10, born: 0, duration: MEMORY_S })
    expect(fx.list.length).toBe(0)
    const fb = new Framebuffer(WIDTH, HEIGHT)
    fx.draw(fb, camera(1), 2)
    expect(fb.pixels.every((v) => v === 0)).toBe(true)
  })
})

describe('absorption', () => {
  test('absorption darkens, never adds light', () => {
    const layer = new CloudLayer()
    layer.ensure(WIDTH, HEIGHT)
    layer.setLevel('vivid')
    for (let y = 0; y < layer.height; y++) {
      for (let x = 0; x < layer.width; x++) {
        if ((x + y) % 3 === 0) {
          layer.depositAbsorb(x, y, 4)
        }
      }
    }
    layer.finish()
    const fb = new Framebuffer(WIDTH, HEIGHT)
    fb.clear(C.white)
    const out = composeRGBA(fb, null, 1, layer)
    const base = PALETTE_RGB[C.white * 3]
    let darker = 0
    for (let i = 0; i < out.length; i += 4) {
      expect(out[i]).toBeLessThanOrEqual(PALETTE_RGB[C.white * 3])
      expect(out[i + 1]).toBeLessThanOrEqual(PALETTE_RGB[C.white * 3 + 1])
      expect(out[i + 2]).toBeLessThanOrEqual(PALETTE_RGB[C.white * 3 + 2])
      if (out[i] < base) {
        darker++
      }
    }
    expect(darker).toBeGreaterThan(0)
    expect(maxRGB(layer.rgba)).toBe(0)
    expect(maxAlpha(layer.shade)).toBeGreaterThan(0)
  })
})

describe('cloud layer threads', () => {
  function frame(layer: CloudLayer, on: boolean, realTime: number): Uint8ClampedArray {
    layer.ensure(467, 300)
    layer.clear()
    layer.setThreads(on, realTime)
    let s = 7
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
    for (let i = 0; i < 60; i++) {
      layer.depositBlob(rnd() * layer.width, rnd() * layer.height, 1.5, 0.62, 0.6, 0.98, 0.1 * (0.5 + rnd()))
    }
    layer.finish()
    return Uint8ClampedArray.from(layer.rgba)
  }

  function differs(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
    let n = 0
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) {
        n++
      }
    }
    return n
  }

  test('threads are drawn only in the dark ages and fade out over seconds', () => {
    const dark = frame(new CloudLayer(), true, 0)
    const later = new CloudLayer()
    const none = frame(new CloudLayer(), false, 0)
    expect(differs(dark, none)).toBeGreaterThan(0)
    frame(later, true, 0)
    let half = dark
    for (let t = 0.25; t <= 1.5; t += 0.25) {
      half = frame(later, false, t)
    }
    let gone = half
    for (let t = 1.75; t <= 4.5; t += 0.25) {
      gone = frame(later, false, t)
    }
    const goneAgain = frame(later, false, 5)
    expect(differs(half, none)).toBeGreaterThan(0)
    expect(differs(half, dark)).toBeGreaterThan(0)
    expect(differs(gone, none)).toBe(0)
    expect(differs(goneAgain, none)).toBe(0)
  })
})
