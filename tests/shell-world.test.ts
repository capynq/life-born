import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { BARE_SCENE } from '../src/render/deathStore'
import { Effects, MEMORY_S } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import {
  NOVA_MAX_WORLD,
  drawShellAt,
  filamentArcs,
  novaRadius,
  shellLod,
  shellSeed,
  type ShellStyle,
} from '../src/render/shells'

const STYLE: ShellStyle = { rim: [C.cyan, C.ice, C.white], emit: 0.5 }
const SIZE = 201
const CENTRE = 100

function extent(fb: Framebuffer): number {
  let max = 0
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      if (fb.pixels[y * fb.width + x] !== 0) {
        max = Math.max(max, Math.hypot(x - CENTRE, y - CENTRE))
      }
    }
  }
  return max
}

function drawAt(rPx: number, seed: number, tone = 0.5): Framebuffer {
  const fb = new Framebuffer(SIZE, SIZE)
  drawShellAt(fb, CENTRE, CENTRE, rPx, 1, tone, STYLE, seed)
  return fb
}

describe('shell radii in world units', () => {
  test('a nova shell grows monotonically to its world maximum', () => {
    expect(novaRadius(0, NOVA_MAX_WORLD)).toBeCloseTo(0, 9)
    expect(novaRadius(1, NOVA_MAX_WORLD)).toBeCloseTo(NOVA_MAX_WORLD, 9)
    let prev = -1
    for (let k = 0; k <= 20; k++) {
      const r = novaRadius(k / 20, NOVA_MAX_WORLD)
      expect(r).toBeGreaterThanOrEqual(prev)
      prev = r
    }
  })
})

describe('on-screen size follows zoom', () => {
  test('the drawn ring is as far from the star as its art-pixel radius, and doubles when the radius doubles', () => {
    const small = extent(drawAt(10, 7))
    const large = extent(drawAt(20, 7))
    expect(small).toBeGreaterThan(9)
    expect(small).toBeLessThan(12)
    expect(large).toBeGreaterThan(19)
    expect(large).toBeLessThan(23)
    expect(large / small).toBeGreaterThan(1.7)
    expect(large / small).toBeLessThan(2.3)
  })

  test('a nova shell at zoom z has art radius novaRadius * z, so zooming in grows the ring', () => {
    const cam = new Camera()
    cam.setView(SIZE, SIZE)
    const at = (zoom: number): Framebuffer => {
      cam.zoom = zoom
      const fx = new Effects()
      fx.add({ kind: 'nova', x: 0, y: 0, born: 0, duration: 1, shellWorld: 10 })
      const fb = new Framebuffer(SIZE, SIZE)
      fx.draw(fb, cam, 0.5)
      return fb
    }
    const small = extent(at(1))
    expect(small).toBeGreaterThan(0)
    expect(extent(at(4)) / small).toBeGreaterThan(3)
  })
})

describe('LOD', () => {
  test('below about 3 px the ring fades to a soft dot, and above it is a full ring', () => {
    expect(shellLod(0.2).dot).toBe(0)
    expect(shellLod(0.2).ring).toBe(false)
    expect(shellLod(2).ring).toBe(false)
    expect(shellLod(2).dot).toBeGreaterThan(0)
    expect(shellLod(2).dot).toBeLessThan(1)
    expect(shellLod(3).ring).toBe(true)
    expect(shellLod(40).ring).toBe(true)
  })

  test('a sub-pixel shell draws almost nothing, a larger one a visible ring', () => {
    expect(extent(drawAt(0.4, 3))).toBeLessThanOrEqual(2)
    expect(extent(drawAt(5, 3))).toBeGreaterThan(4)
  })
})

describe('determinism', () => {
  test('the same seed gives the same shape, and a different seed a different one', () => {
    const first = drawAt(30, 42).pixels
    const again = drawAt(30, 42).pixels
    const other = drawAt(30, 43).pixels
    expect(Array.from(first)).toEqual(Array.from(again))
    expect(Array.from(first)).not.toEqual(Array.from(other))
  })

  test('the seed is derived from the star id and the event time, not the wall clock', () => {
    expect(shellSeed(12, 3.5)).toBe(shellSeed(12, 3.5))
    expect(shellSeed(12, 3.5)).not.toBe(shellSeed(13, 3.5))
    expect(filamentArcs(9, 40)).toEqual(filamentArcs(9, 40))
    expect(filamentArcs(9, 40)).not.toEqual(filamentArcs(10, 40))
  })
})

describe('filaments', () => {
  test('none below 8 px, and more as the shell grows on screen', () => {
    expect(filamentArcs(4, 5)).toEqual([])
    expect(filamentArcs(4, 12).length).toBeGreaterThan(0)
    expect(filamentArcs(4, 60).length / 4).toBeGreaterThan(filamentArcs(4, 12).length / 4)
    expect(filamentArcs(4, 500).length / 4).toBeLessThanOrEqual(5)
  })
})

describe('clouds', () => {
  test('a remnant deposits a haze in the cloud layer', () => {
    const cam = new Camera()
    cam.setView(96, 96)
    cam.zoom = 6
    const fx = new Effects()
    fx.add({ kind: 'death', x: 0, y: 0, born: 0, duration: MEMORY_S, shape: 'neutron', seed: 5, mass: 16, bodyId: -1, fast: false })
    fx.update(3)
    const clouds = new CloudLayer()
    clouds.ensure(96, 96)
    clouds.clear()
    fx.drawUnder(new Framebuffer(96, 96), cam, 3, { ...BARE_SCENE, clouds })
    clouds.finish()
    expect(clouds.hasEmission).toBe(true)
  })
})
