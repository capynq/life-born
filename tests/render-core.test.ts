import { describe, expect, test } from 'bun:test'
import { inflateSync } from 'node:zlib'
import { Starfield } from '../src/render/background'
import { Bloom } from '../src/render/bloom'
import { Camera } from '../src/render/camera'
import { composeRGBA } from '../src/render/compose'
import { DustLayer } from '../src/render/dust'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { encodePNG } from '../src/render/png'
import { C, PALETTE_ABGR, PALETTE_HEX, PALETTE_RGB, PALETTE_SIZE, RAMP } from '../src/render/palette'
import { rampIndex } from '../src/render/dither'
import { circle, ditherCircle, fillCircle, line, ring } from '../src/render/raster'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'

function countPixels(fb: Framebuffer, index: number): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] === index) {
      n++
    }
  }
  return n
}

function countNonZero(fb: Framebuffer): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] !== 0) {
      n++
    }
  }
  return n
}

describe('palette', () => {
  test('48 distinct hex colours, ABGR matches RGB, ramps in range', () => {
    expect(PALETTE_SIZE).toBe(48)
    expect(PALETTE_HEX.length).toBe(48)
    for (const hex of PALETTE_HEX) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/)
    }
    expect(new Set(PALETTE_HEX).size).toBe(48)

    for (let i = 0; i < 48; i++) {
      const abgr = PALETTE_ABGR[i]
      expect(abgr & 0xff).toBe(PALETTE_RGB[i * 3])
      expect((abgr >>> 8) & 0xff).toBe(PALETTE_RGB[i * 3 + 1])
      expect((abgr >>> 16) & 0xff).toBe(PALETTE_RGB[i * 3 + 2])
      expect(abgr >>> 24).toBe(255)
    }

    for (const ramp of Object.values(RAMP)) {
      for (const value of ramp) {
        expect(Number.isInteger(value)).toBe(true)
        expect(value >= 0 && value < 48).toBe(true)
      }
    }
    expect(C.toxic).toBe(47)
  })
})

describe('endianness', () => {
  test('host is little-endian', () => {
    expect(new Uint8Array(new Uint32Array([1]).buffer)[0]).toBe(1)
  })
})

describe('dither', () => {
  test('ramp [3, 7] resolves at t = 0, 0.5, 1', () => {
    const ramp = [3, 7]
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        expect(rampIndex(ramp, 0, x, y)).toBe(3)
        expect(rampIndex(ramp, 1, x, y)).toBe(7)
      }
    }
    let sevens = 0
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (rampIndex(ramp, 0.5, x, y) === 7) {
          sevens++
        }
      }
    }
    expect(sevens).toBe(8)
  })
})

describe('raster', () => {
  test('fillCircle, line and ring clip and count correctly', () => {
    const fb = new Framebuffer(64, 64)

    fb.clear(0)
    fillCircle(fb, 32, 32, 10, C.white)
    const discCount = countPixels(fb, C.white)
    expect(discCount).toBeGreaterThanOrEqual(283)
    expect(discCount).toBeLessThanOrEqual(345)

    fb.clear(0)
    line(fb, 0, 0, 10, 5, C.white)
    expect(countPixels(fb, C.white)).toBe(11)

    fb.clear(0)
    fillCircle(fb, -500, -500, 10, C.white)
    line(fb, -500, -500, -490, -495, C.white)
    ring(fb, -500, -500, 5, 10, C.white)
    circle(fb, -500, -500, 10, C.white)
    expect(countNonZero(fb)).toBe(0)

    fb.clear(0)
    fillCircle(fb, 32, 32, 0.5, C.white)
    expect(countPixels(fb, C.white)).toBe(1)
  })
})

describe('palette invariant', () => {
  test('every drawn pixel is a palette index and every output word is a palette colour', () => {
    const width = 200
    const height = 120
    const fb = new Framebuffer(width, height)
    const cam = new Camera()
    cam.setView(width, height)
    const rng = new Rng(5)
    const bodies = new Bodies(2000)
    for (let i = 0; i < 2000; i++) {
      bodies.add({ kind: Kind.Dust, x: rng.range(-150, 150), y: rng.range(-90, 90), mass: 0.001, radius: 0.5 })
    }

    fb.clear(C.void)
    new Starfield(3).draw(fb, cam, 1.3)
    new DustLayer().draw(fb, bodies, cam)
    fillCircle(fb, 50, 50, 8, C.ember)
    ring(fb, 120, 60, 10, 20, C.teal, 0.7)
    ditherCircle(fb, 150, 30, 12, C.lava, C.lavaBright, 0.4)

    const effects = new Effects()
    effects.add({ kind: 'shockwave', x: 0, y: 0, born: 0, duration: 2, maxRadius: 80, color: C.haze })
    effects.add({ kind: 'flash', x: 10, y: 5, born: 0, duration: 1, radius: 20, color: C.lavaBright })
    effects.draw(fb, cam, 0.7)

    for (let i = 0; i < fb.pixels.length; i++) {
      expect(fb.pixels[i]).toBeLessThan(48)
    }

    const out = new Uint8Array(width * height * 4)
    fb.toRGBA(out)
    const words = new Uint32Array(out.buffer, 0, width * height)
    const allowed = new Set<number>(PALETTE_ABGR)
    for (let i = 0; i < words.length; i++) {
      expect(allowed.has(words[i])).toBe(true)
    }
  })
})

describe('camera', () => {
  test('world/screen round trip and zoom anchoring', () => {
    const cam = new Camera()
    cam.setView(320, 180)
    cam.x = 3.5
    cam.y = -7.25
    cam.zoom = 2.5
    const rng = new Rng(9)
    for (let i = 0; i < 20; i++) {
      const px = rng.range(-500, 500)
      const py = rng.range(-500, 500)
      expect(Math.abs(cam.screenToWorldX(cam.worldToScreenX(px)) - px)).toBeLessThan(1e-9)
      expect(Math.abs(cam.screenToWorldY(cam.worldToScreenY(py)) - py)).toBeLessThan(1e-9)
    }

    const sx = 97
    const sy = 41
    const wx = cam.screenToWorldX(sx)
    const wy = cam.screenToWorldY(sy)
    cam.zoomAt(sx, sy, 1.7)
    expect(Math.abs(cam.screenToWorldX(sx) - wx)).toBeLessThan(1e-9)
    expect(Math.abs(cam.screenToWorldY(sy) - wy)).toBeLessThan(1e-9)

    for (let i = 0; i < 100; i++) {
      cam.zoomAt(160, 90, 10)
    }
    expect(cam.zoom).toBeLessThanOrEqual(cam.maxZoom)
  })
})

describe('bloom', () => {
  test('zero emissive gives black, a centre emit glows and falls off', () => {
    const fb = new Framebuffer(64, 64)
    const bloom = new Bloom(4)
    bloom.process(fb, 1)
    for (let i = 0; i < bloom.rgba.length; i += 4) {
      expect(bloom.rgba[i]).toBe(0)
      expect(bloom.rgba[i + 1]).toBe(0)
      expect(bloom.rgba[i + 2]).toBe(0)
    }

    fb.emit(32, 32, C.white, 5)
    bloom.process(fb, 1)
    const cx = 8
    const cy = 8
    const w = bloom.width
    const at = (x: number) => bloom.rgba[(cy * w + x) * 4]
    expect(at(cx)).toBeGreaterThan(0)
    for (let x = cx; x < cx + 3; x++) {
      expect(at(x + 1)).toBeLessThanOrEqual(at(x))
    }
  })
})

describe('png', () => {
  test('signature, IHDR size and IDAT scanlines', () => {
    const rgba = new Uint8Array(16)
    for (let i = 0; i < 16; i++) {
      rgba[i] = i * 11
    }
    const png = encodePNG(2, 2, rgba)
    expect(Array.from(png.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])

    const view = new DataView(png.buffer, png.byteOffset, png.byteLength)
    expect(view.getUint32(16)).toBe(2)
    expect(view.getUint32(20)).toBe(2)

    let offset = 8
    let idat: Uint8Array | null = null
    while (offset < png.length) {
      const length = view.getUint32(offset)
      const type = String.fromCharCode(...png.subarray(offset + 4, offset + 8))
      if (type === 'IDAT') {
        idat = png.subarray(offset + 8, offset + 8 + length)
        break
      }
      offset += 12 + length
    }
    expect(idat).not.toBeNull()
    const raw = new Uint8Array(inflateSync(idat as Uint8Array))
    const expected = new Uint8Array([0, ...rgba.subarray(0, 8), 0, ...rgba.subarray(8, 16)])
    expect(Array.from(raw)).toEqual(Array.from(expected))
  })
})

describe('compose', () => {
  test('scale 3 without bloom yields nearest-upscaled RGBA', () => {
    const fb = new Framebuffer(4, 3)
    fb.clear(C.navy)
    fb.set(0, 0, C.lava)
    const out = composeRGBA(fb, null, 3)
    expect(out.length).toBe(4 * 3 * 3 * 3 * 4)
    const expected = [PALETTE_RGB[C.lava * 3], PALETTE_RGB[C.lava * 3 + 1], PALETTE_RGB[C.lava * 3 + 2], 255]
    const outW = 4 * 3
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        const o = (y * outW + x) * 4
        expect(Array.from(out.subarray(o, o + 4))).toEqual(expected)
      }
    }
  })
})
