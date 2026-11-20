import { describe, expect, test } from 'bun:test'
import { Camera } from '../src/render/camera'
import { CloudLayer } from '../src/render/cloudLayer'
import { Effects, MEMORY_S } from '../src/render/effects'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import {
  NOVA_MAX_WORLD,
  PLANETARY_SPEED_WORLD,
  PLANETARY_START_WORLD,
  REMNANT_MAX_WORLD,
  REMNANT_START_WORLD,
  drawShellAt,
  filamentArcs,
  novaRadius,
  planetaryRadius,
  sedovRadius,
  shellLod,
  shellSeed,
  type ShellStyle,
} from '../src/render/shells'

const STYLE: ShellStyle = { rim: [C.cyan, C.ice, C.white], interior: C.starWhiteBlue, filament: C.starRed, emit: 0.5 }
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
  test('a supernova remnant expands monotonically, Sedov-like, from its start radius to its maximum', () => {
    const duration = MEMORY_S
    expect(sedovRadius(0, duration, REMNANT_MAX_WORLD)).toBeCloseTo(REMNANT_START_WORLD, 9)
    expect(sedovRadius(duration, duration, REMNANT_MAX_WORLD)).toBeCloseTo(REMNANT_MAX_WORLD, 9)
    let prev = -1
    for (let k = 0; k <= 70; k++) {
      const r = sedovRadius((k / 70) * duration, duration, REMNANT_MAX_WORLD)
      expect(r).toBeGreaterThan(prev)
      prev = r
    }
    const quarter = (sedovRadius(duration / 4, duration, REMNANT_MAX_WORLD) - REMNANT_START_WORLD) / (REMNANT_MAX_WORLD - REMNANT_START_WORLD)
    expect(quarter).toBeCloseTo(Math.pow(0.25, 0.4), 9)
    const early = sedovRadius(0.1 * duration, duration, REMNANT_MAX_WORLD) - sedovRadius(0, duration, REMNANT_MAX_WORLD)
    const late = sedovRadius(duration, duration, REMNANT_MAX_WORLD) - sedovRadius(0.9 * duration, duration, REMNANT_MAX_WORLD)
    expect(early).toBeGreaterThan(late * 2)
  })

  test('a planetary nebula grows linearly at a constant speed, and stays much smaller than a remnant', () => {
    expect(planetaryRadius(0)).toBeCloseTo(PLANETARY_START_WORLD, 9)
    const step = planetaryRadius(2) - planetaryRadius(1)
    expect(step).toBeCloseTo(PLANETARY_SPEED_WORLD, 9)
    expect(planetaryRadius(3) - planetaryRadius(2)).toBeCloseTo(step, 9)
    expect(planetaryRadius(MEMORY_S)).toBeLessThan(sedovRadius(MEMORY_S, MEMORY_S, REMNANT_MAX_WORLD) * 0.7)
  })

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

  test('a remnant at zoom z has art radius sedovRadius * z, so zooming in grows the ring', () => {
    const cam = new Camera()
    cam.setView(SIZE, SIZE)
    const fxSmall = new Effects()
    const fxLarge = new Effects()
    cam.zoom = 1
    fxSmall.add({ kind: 'shell', x: 0, y: 0, born: 0, duration: 1, maxWorld: REMNANT_MAX_WORLD })
    const a = new Framebuffer(SIZE, SIZE)
    fxSmall.draw(a, cam, 0.9)
    cam.zoom = 4
    fxLarge.add({ kind: 'shell', x: 0, y: 0, born: 0, duration: 1, maxWorld: REMNANT_MAX_WORLD })
    const b = new Framebuffer(SIZE, SIZE)
    fxLarge.draw(b, cam, 0.9)
    expect(extent(a)).toBeGreaterThan(0)
    expect(extent(b) / extent(a)).toBeGreaterThan(3)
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

  test('a small shell draws no filament pixels', () => {
    const fb = new Framebuffer(SIZE, SIZE)
    drawShellAt(fb, CENTRE, CENTRE, 5, 1, 0.5, STYLE, 8)
    expect(Array.from(fb.pixels).includes(STYLE.filament)).toBe(false)
  })
})

describe('clouds', () => {
  test('a remnant memory deposits a haze in the cloud layer, and draws nothing without one', () => {
    const cam = new Camera()
    cam.setView(96, 96)
    cam.zoom = 6
    const fx = new Effects()
    fx.add({ kind: 'remnant', x: 0, y: 0, born: 0, duration: MEMORY_S, seed: 5 })
    const clouds = new CloudLayer()
    clouds.ensure(96, 96)
    clouds.clear()
    fx.draw(new Framebuffer(96, 96), cam, 3, 1, clouds)
    clouds.finish()
    expect(clouds.hasEmission).toBe(true)
  })
})
