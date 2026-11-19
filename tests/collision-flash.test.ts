import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { Effects } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { emitDisc, fillCircle } from '../src/render/raster'

const WIDTH = 1280
const HEIGHT = 800
const FLASH_RADIUS = 16
const CENTRE_RADIUS = 24

function camera(zoom: number): Camera {
  const cam = new Camera()
  cam.setView(WIDTH, HEIGHT)
  cam.zoom = zoom
  return cam
}

function pixelChecksum(fb: Framebuffer): number {
  let h = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    h = (Math.imul(h, 31) + fb.pixels[i]) | 0
  }
  return h >>> 0
}

function countIndex(fb: Framebuffer, index: number): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] === index) {
      n++
    }
  }
  return n
}

function countLit(fb: Framebuffer): number {
  let n = 0
  for (let i = 0; i < fb.pixels.length; i++) {
    if (fb.pixels[i] !== 0) {
      n++
    }
  }
  return n
}

function centreDensity(fb: Framebuffer): number {
  const cx = fb.width / 2
  const cy = fb.height / 2
  let lit = 0
  let area = 0
  for (let y = 0; y < fb.height; y++) {
    for (let x = 0; x < fb.width; x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > CENTRE_RADIUS) {
        continue
      }
      area++
      if (fb.pixels[y * fb.width + x] !== 0) {
        lit++
      }
    }
  }
  return lit / area
}

function drawFlash(zoom: number, p: number): Framebuffer {
  const fx = new Effects()
  fx.add({ kind: 'flash', x: 0, y: 0, born: 0, duration: 1, radius: FLASH_RADIUS, color: C.white })
  const fb = new Framebuffer(WIDTH, HEIGHT)
  fx.draw(fb, camera(zoom), p)
  return fb
}

function drawNebula(zoom: number): Framebuffer {
  const fx = new Effects()
  fx.add({ kind: 'nebula', x: 0, y: 0, born: 0, duration: 60, radius: 80, ramp: 'magenta', seed: 9 })
  const fb = new Framebuffer(WIDTH, HEIGHT)
  fx.draw(fb, camera(zoom), 0)
  return fb
}

describe('collision flash', () => {
  test('a collision flash at close zoom covers at most a spark, not the frame', () => {
    const fb = drawFlash(400, 0.05)
    expect(countIndex(fb, C.white)).toBeLessThanOrEqual(WIDTH * HEIGHT * 0.01)
  })

  test('the flash at galaxy zoom looks as before', () => {
    const cam = camera(2)
    const p = 0.05
    const fade = 1 - p
    const radius = FLASH_RADIUS * cam.zoom
    const sx = Math.round(cam.worldToScreenX(0))
    const sy = Math.round(cam.worldToScreenY(0))
    const reference = new Framebuffer(WIDTH, HEIGHT)
    emitDisc(reference, sx, sy, radius, C.white, 3 * fade * fade)
    fillCircle(reference, sx, sy, radius * fade, C.white)
    const fb = drawFlash(2, p)
    expect(countIndex(fb, C.white)).toBe(countIndex(reference, C.white))
    expect(countIndex(fb, C.white)).toBe(2893)
    expect(pixelChecksum(fb)).toBe(2762016568)
  })
})

describe('collision nebula', () => {
  test('a nebula around a close camera is a faint haze', () => {
    const galaxy = centreDensity(drawNebula(2))
    const close = centreDensity(drawNebula(400))
    expect(close).toBeLessThanOrEqual(galaxy * 0.2)
  })

  test('the nebula at galaxy zoom is unchanged', () => {
    const fb = drawNebula(2)
    expect(countLit(fb)).toBe(7532)
    expect(pixelChecksum(fb)).toBe(2475225630)
  })
})
