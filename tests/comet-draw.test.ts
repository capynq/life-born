import { describe, expect, test } from 'bun:test'
import { drawComets } from '../src/render/cometDraw'
import { drawCometBody } from '../src/render/cometBody'
import { drawImpactFlash } from '../src/render/impactFlash'
import { Framebuffer } from '../src/render/framebuffer'
import { emptyAim } from '../src/systems/comet'
import { C } from '../src/render/palette'
import { drawnPlanetPx } from '../src/render/planetSize'
import { generateSystem } from '../src/systems'
import type { ImpactItem } from '../src/render/impactTypes'

function item(over: Partial<ImpactItem>): ImpactItem {
  return { key: 1, slot: 0, tier: 3, shower: false, shielded: false, sizeKm: 300, shape: 7, hitStep: 0, hitYear: 0, hitEpoch: 0, aim: emptyAim(), years: 0, dx: 0, dy: 0, rAU: 2, tx: 1, ty: 0, endDx: 0, endDy: 0, inX: -1, inY: 0, reach: 10, shown: 1, landed: false, landedAt: 0, glow: 0, ...over }
}

function lit(fb: Framebuffer): number {
  let n = 0
  for (let k = 0; k < fb.pixels.length; k++) {
    if (fb.pixels[k] !== C.void) {
      n++
    }
  }
  return n
}

describe('the impactors in the system view draw nothing they should not', () => {
  test('no items, or a zero alpha, leaves the frame untouched', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawComets(fb, 50, 50, 100, [], 1)
    drawComets(fb, 50, 50, 100, [item({ dx: 0.2 })], 0)
    expect(lit(fb)).toBe(0)
  })

  test('only those bound for the worlds asked for are drawn, falling or landed', () => {
    for (const landed of [false, true]) {
      const seen = [1 << 2, ~(1 << 2)].map((slots) => {
        const fb = new Framebuffer(100, 100)
        fb.clear(C.void)
        drawComets(fb, 20, 30, 100, [item({ slot: 2, landed, glow: 1, dx: 0.3, dy: 0.2, endDx: 0.3, endDy: 0.2 })], 1, -1, null, slots)
        return lit(fb)
      })
      expect(seen[0]).toBeGreaterThan(0)
      expect(seen[1]).toBe(0)
    }
  })

  test('the head is a bright core in ice at the star plus its drawn offset times the scale, a giant warmer and a pixel wider', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawComets(fb, 20, 30, 100, [item({ dx: 0.3, dy: 0.2, rAU: 9 })], 1)
    expect(fb.get(50, 50)).toBe(C.white)
    expect(fb.get(49, 50)).toBe(C.ice)
    expect(fb.get(49, 49)).toBe(C.void)
    expect(lit(fb)).toBeGreaterThanOrEqual(5)
    expect(lit(fb)).toBeLessThanOrEqual(20)
    const big = new Framebuffer(100, 100)
    big.clear(C.void)
    drawComets(big, 20, 30, 100, [item({ dx: 0.3, dy: 0.2, tier: 4, rAU: 9 })], 1)
    expect(big.get(50, 50)).toBe(C.white)
    expect(big.get(49, 50)).toBe(C.starPale)
    expect(big.get(49, 49)).toBe(C.sand)
  })

  test('the tail points away from the star and grows as the comet nears it; a frozen comet far out keeps a short one', () => {
    const length = (rAU: number): number => {
      const fb = new Framebuffer(100, 100)
      fb.clear(C.void)
      drawComets(fb, 10, 50, 100, [item({ dx: 0.4, dy: 0, rAU, tx: 1, ty: 0 })], 1)
      let far = 0
      for (let x = 51; x < 100; x++) {
        for (let y = 45; y <= 55; y++) {
          far = fb.get(x, y) !== C.void ? Math.max(far, x - 50) : far
        }
      }
      for (let x = 0; x < 48; x++) {
        expect(fb.get(x, 50)).toBe(C.void)
      }
      return far
    }
    expect(length(30)).toBeLessThanOrEqual(3)
    expect(length(30)).toBeGreaterThanOrEqual(2)
    expect(length(9)).toBeGreaterThan(3)
    expect(length(2)).toBeGreaterThan(length(9))
    expect(length(0.5)).toBeGreaterThan(length(2))
  })

  test('an awake comet has a blue gas tail and a dust tail, a world in the way keeps its pixels, and the head and the close-up body draw the same tails', () => {
    const count = (fb: Framebuffer, inks: number[]): number => fb.pixels.filter((p) => inks.includes(p)).length
    const blank = (): Framebuffer => {
      const fb = new Framebuffer(100, 100)
      fb.clear(C.void)
      return fb
    }
    const near = blank()
    drawComets(near, 10, 50, 100, [item({ dx: 0.3, dy: 0, rAU: 0.8 })], 1)
    expect(count(near, [C.cyan, C.teal])).toBeGreaterThan(15)
    expect(count(near, [C.sand, C.rockyDust, C.rock])).toBeGreaterThan(25)
    const world = blank()
    world.pixels.fill(C.ochre, 50 * 100 + 50, 50 * 100 + 60)
    drawComets(world, 10, 50, 100, [item({ dx: 0.3, dy: 0, rAU: 0.8 })], 1)
    expect([...world.pixels.subarray(5050, 5060)]).toEqual(Array.from({ length: 10 }, () => C.ochre))
    const look = { shape: 7, sizeKm: 300, rAU: 0.8, tailX: 1, tailY: 0, tier: 3 }
    const small = blank()
    drawCometBody(small, 40, 50, 1.19, look, { x: -1, y: 0 })
    const grown = blank()
    drawCometBody(grown, 40, 50, 1.21, look, { x: -1, y: 0 })
    let moved = 0
    for (let k = 0; k < small.pixels.length; k++) {
      moved += small.pixels[k] === grown.pixels[k] ? 0 : 1
    }
    expect(moved).toBeLessThan(30)
  })

  test('nothing is drawn for a comet outside the reach of its system', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawComets(fb, 50, 50, 100, [item({ dx: 0.3, shown: 0 })], 1)
    expect(lit(fb)).toBe(0)
  })

  test('a shielded head bends aside and passes its world', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawComets(fb, 50, 50, 100, [item({ shielded: true, rAU: 30, dx: 0, dy: 0, endDx: 0, endDy: 0, inX: 0, inY: -1 })], 1)
    expect(fb.get(50, 50)).toBe(C.void)
    let near = 0
    for (let y = 40; y <= 60; y++) {
      for (let x = 40; x <= 60; x++) {
        near += fb.get(x, y) !== C.void && Math.hypot(x - 50, y - 50) >= 6 ? 1 : 0
      }
    }
    expect(near).toBeGreaterThan(0)
  })

  test('a landed impactor is a flash at its planet, and the grown comet draws its own body instead of the dot', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawComets(fb, 50, 50, 100, [item({ landed: true, glow: 1, endDx: 0.1, endDy: 0 })], 1)
    expect(fb.get(59, 50)).toBe(C.white)
    const skipped = new Framebuffer(100, 100)
    skipped.clear(C.void)
    drawComets(skipped, 50, 50, 100, [item({ key: 5 })], 1, 5)
    expect(lit(skipped)).toBe(0)
  })

  test('the comet body draws a nucleus, with the tail pointing away from the star', () => {
    const fb = new Framebuffer(100, 100)
    fb.clear(C.void)
    drawCometBody(fb, 40, 50, 6, { shape: 3, sizeKm: 400, rAU: 1, tailX: 1, tailY: 0, tier: 3 }, { x: -1, y: 0 })
    expect(fb.get(40, 50)).not.toBe(C.void)
    expect(lit(fb)).toBeGreaterThan(60)
    let right = 0
    let left = 0
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        if (fb.get(x, y) !== C.void) {
          x > 52 ? right++ : x < 28 ? left++ : 0
        }
      }
    }
    expect(right).toBeGreaterThan(left)
  })

  test('a detailed nucleus is not a circle, and is lit on the side of the star', () => {
    const fb = new Framebuffer(80, 80)
    fb.clear(C.void)
    drawCometBody(fb, 40, 40, 12, { shape: 99, sizeKm: 600, rAU: 9, tailX: 1, tailY: 0, tier: 3 }, { x: -1, y: 0 })
    let minR = Infinity
    let maxR = 0
    for (let a = 0; a < 64; a++) {
      const ux = Math.cos((a / 64) * 2 * Math.PI)
      const uy = Math.sin((a / 64) * 2 * Math.PI)
      let edge = 0
      for (let d = 0; d < 39; d += 0.5) {
        edge = fb.get(40 + ux * d, 40 + uy * d) !== C.void ? d : edge
      }
      minR = Math.min(minR, edge)
      maxR = Math.max(maxR, edge)
    }
    expect(maxR / minR).toBeGreaterThan(1.25)
    const bright = (x0: number, x1: number): number => {
      let n = 0
      for (let y = 34; y <= 46; y++) {
        for (let x = x0; x <= x1; x++) {
          n += fb.get(x, y) === C.rock || fb.get(x, y) === C.rockyDust ? 1 : 0
        }
      }
      return n
    }
    expect(bright(30, 38)).toBeGreaterThan(bright(42, 50))
  })

  test('a frozen comet far out has no coma or tail; near the star both grow', () => {
    const count = (rAU: number): number => {
      const fb = new Framebuffer(200, 120)
      fb.clear(C.void)
      drawCometBody(fb, 40, 60, 8, { shape: 5, sizeKm: 400, rAU, tailX: 1, tailY: 0, tier: 3 }, { x: -1, y: 0 })
      return lit(fb)
    }
    const nucleusOnly = count(9)
    expect(nucleusOnly).toBeLessThan(400)
    expect(count(1.5)).toBeGreaterThan(nucleusOnly)
    expect(count(0.5)).toBeGreaterThan(count(1.5))
  })
})

describe('the impact on the globe', () => {
  test('stays on the globe, inside its radius budget, a giant bigger, and leaves nothing at the end', () => {
    const spread = (tier: number, phase: number): number => {
      const fb = new Framebuffer(120, 120)
      fb.clear(C.void)
      drawImpactFlash(fb, 60, 60, 30, { x: -0.36, y: -0.48, phase, tier, planetIndex: 0 })
      let far = 0
      for (let y = 0; y < 120; y++) {
        for (let x = 0; x < 120; x++) {
          if (fb.get(x, y) !== C.void) {
            expect(Math.hypot(x + 0.5 - 60, y + 0.5 - 60)).toBeLessThanOrEqual(30)
            far = Math.max(far, Math.hypot(x + 0.5 - (60 - 0.36 * 30), y + 0.5 - (60 - 0.48 * 30)))
          }
        }
      }
      return far
    }
    expect(spread(3, 0)).toBeGreaterThan(0)
    expect(spread(3, 0.6)).toBeLessThanOrEqual(30 * 0.32 * 1.25 + 2)
    expect(spread(4, 0.6)).toBeGreaterThan(spread(3, 0.6))
    expect(spread(3, 1)).toBe(0)
  })
})

describe('the mark on the world a comet will strike', () => {
  test('stands outside the disc of a world of any size', () => {
    const system = generateSystem(21)
    const zoom = 150
    let large = 0
    for (const planet of system.planets) {
      const px = drawnPlanetPx(system, planet, zoom)
      const far = item({ slot: planet.index, dx: 0.6, rAU: 30 })
      const marked = new Framebuffer(200, 200)
      marked.clear(C.void)
      drawComets(marked, 100, 100, zoom, [far], 1, -1, system)
      const reach = Math.max(3, Math.round(px * Math.SQRT1_2 + 1.5))
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        expect(marked.get(100 + sx * reach, 100 + sy * reach)).toBe(C.ice)
      }
      expect(Math.hypot(reach, reach)).toBeGreaterThan(px)
      large += reach > 3 ? 1 : 0
    }
    expect(large).toBeGreaterThan(0)
  })
})
