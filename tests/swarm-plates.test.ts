import { describe, expect, test } from 'bun:test'
import { starBasePx } from '../src/render/starSize'
import { ART_SCALE } from '../src/config'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { pickTarget, type PickHit } from '../src/render/pick'
import { Kind } from '../src/sim/bodies'
import { closeEndPx, closeFrameZoom, closeMaxZoom, deepEndPx, DEEP_MAX_PX, Z0 } from '../src/render/closeup'
import { selfTarget } from '../src/render/closeSelfSize'
import { Framebuffer } from '../src/render/framebuffer'
import { ANTIPODE, CELLS, layoutOf, NEIGHBOURS } from '../src/render/plateLattice'
import { LAYOUT_CAP, PLATE_COUNT } from '../src/render/plates.constants'
import { drawPlates, type PlateLook } from '../src/render/plateShell'
import { PLATE_TABLES, PlateTables } from '../src/render/plateTables'
import { roomPx, swarmRadiusPx, type SwarmedStar } from '../src/render/swarmSize'
import { CAGE_PX, CORE_SHARE } from '../src/render/swarmSize.constants'
import { drawnOrbitRadius, systemOfStar, type SystemSpec } from '../src/systems'

PLATE_TABLES.finish()

const SEEDS = [1, 7, 101, 28579, 64924]
const EMPTY = 255

function picture(look: PlateLook, radius: number): Uint8Array {
  const fb = new Framebuffer(2 * radius + 8, 2 * radius + 8)
  fb.pixels.fill(EMPTY)
  drawPlates(fb, radius + 4, radius + 4, radius, radius * CORE_SHARE, look, 1, () => {})
  return Uint8Array.from(fb.pixels)
}

const lookOf = (swarm: number, over: Partial<PlateLook> = {}): PlateLook => ({ swarm, hue: 2, seed: 101, spin: 3, tone: 0.6, ...over })

describe('the plate lattice', () => {
  test('a closed sphere of five- and six-sided cells, each with its opposite', () => {
    expect(CELLS).toHaveLength(PLATE_COUNT)
    expect(NEIGHBOURS.every((n) => n.length === 5 || n.length === 6)).toBe(true)
    expect(NEIGHBOURS.filter((n) => n.length === 5)).toHaveLength(12)
    for (let k = 0; k < PLATE_COUNT; k++) {
      expect(ANTIPODE[ANTIPODE[k]]).toBe(k)
    }
  })

  test('the tables bake in slices to what finish() makes at once', () => {
    const slow = new PlateTables()
    let clock = 0
    let pumps = 0
    while (!slow.pump(() => clock++, 3)) {
      pumps++
    }
    expect(pumps).toBeGreaterThan(20)
    expect(Buffer.from(slow.map.texels.buffer).equals(Buffer.from(PLATE_TABLES.map.texels.buffer))).toBe(true)
    expect(Buffer.from(slow.disc.samples.buffer).equals(Buffer.from(PLATE_TABLES.disc.samples.buffer))).toBe(true)
  })
})

describe('the build order', () => {
  test('the same star has the same layout on every load, another star another', () => {
    const kept = layoutOf(101)
    const first = [...kept.rank]
    for (let k = 0; k <= LAYOUT_CAP; k++) {
      layoutOf(5000 + k)
    }
    expect(layoutOf(101)).not.toBe(kept)
    expect([...layoutOf(101).rank]).toEqual(first)
    expect([...layoutOf(102).rank]).not.toEqual(first)
  })

  test('each plate has its own place in the order, the belt first and the poles last', () => {
    for (const seed of SEEDS) {
      const { rank } = layoutOf(seed)
      expect(new Set(rank).size).toBe(PLATE_COUNT)
      expect(Math.min(...rank)).toBeGreaterThan(0)
      expect(Math.max(...rank)).toBeLessThanOrEqual(1)
      const order = CELLS.map((c, k) => ({ lat: Math.abs(c[1]), rank: rank[k] })).sort((a, b) => a.rank - b.rank)
      const mean = (part: typeof order): number => part.reduce((s, p) => s + p.lat, 0) / part.length
      expect(mean(order.slice(0, 15))).toBeLessThan(0.35)
      expect(mean(order.slice(-15))).toBeGreaterThan(0.7)
    }
  })

  test('no pixel of a plate is ever taken away as the share grows', () => {
    for (const radius of [6, 20]) {
      let before = picture(lookOf(0), radius)
      for (let share = 0.02; share <= 1.001; share += 0.02) {
        const now = picture(lookOf(share), radius)
        let lost = 0
        for (let i = 0; i < now.length; i++) {
          lost += before[i] !== EMPTY && now[i] === EMPTY ? 1 : 0
        }
        expect(lost).toBe(0)
        before = now
      }
      const filled = before.filter((p) => p !== EMPTY).length
      expect(filled).toBeGreaterThan(Math.PI * radius * radius * 0.95)
    }
  })

  test('a still clock draws the same picture; a turned one another', () => {
    const a = picture(lookOf(0.5), 40)
    expect(picture(lookOf(0.5), 40)).toEqual(a)
    expect(picture(lookOf(0.5, { spin: 6 }), 40)).not.toEqual(a)
  })
})

function starAt(spec: SystemSpec, over: Partial<SwarmedStar> = {}): SwarmedStar {
  return { radius: 0.4, base: 5, spec, pair: null, ...over }
}

const radiusAt = (star: SwarmedStar, zoom: number): number => swarmRadiusPx(star, zoom, systemViewAlpha(zoom * ART_SCALE))

describe('the size', () => {
  const specs = Array.from({ length: 400 }, (_, k) => systemOfStar(3, 1000 + k)).filter((s) => s.planets.length > 0)

  test('inside the first orbit wherever there is room, between 11 and 26 px in the system view', () => {
    let roomy = 0
    for (const spec of specs) {
      for (const zoom of [60, 120, 321, Z0]) {
        const r = radiusAt(starAt(spec), zoom)
        expect(r).toBeGreaterThanOrEqual(CAGE_PX[0])
        expect(r).toBeLessThanOrEqual(CAGE_PX[1])
        if (roomPx(spec, zoom) >= CAGE_PX[0]) {
          roomy++
          for (const p of spec.planets) {
            expect(r).toBeLessThan(drawnOrbitRadius(p.x * (1 - p.e)) * zoom)
          }
        }
      }
    }
    expect(roomy).toBeGreaterThan(specs.length * 2)
  })

  test('one smooth curve from the dot to the close-up: a 2% zoom step never moves the rim by more than 8% and a pixel', () => {
    for (const spec of specs.slice(0, 60)) {
      for (const base of [1, 5, 10]) {
        const star = starAt(spec, { base, radius: base === 10 ? 1.2 : 0.4 })
        let before = radiusAt(star, 0.05)
        for (let zoom = 0.051; zoom < 40 * Z0; zoom *= 1.02) {
          const now = radiusAt(star, zoom)
          expect(Math.abs(now - before)).toBeLessThan(1 + 0.08 * before)
          before = now
        }
      }
    }
  })
})

describe('a click on the plates', () => {
  test('picks their star where no body is under the pointer', () => {
    const camera = new Camera()
    camera.setView(480, 300)
    camera.zoom = 100
    const view = { count: 1, id: [101], kind: [Kind.Star], x: [0], y: [0], radius: [0.4] }
    const at = (px: number, plates?: ReadonlyMap<number, { px: number }>): PickHit | null => pickTarget({ ...view, plates }, camera, 240 + px, 150, 0, 3)
    expect(at(20)).toBeNull()
    expect(at(20, new Map([[101, { px: 24 }]]))).toEqual({ kind: 'body', index: 0 })
    expect(at(30, new Map([[101, { px: 24 }]]))).toBeNull()
  })
})

describe('the close-up framing', () => {
  const focus = { kind: 'star' as const, giant: false, protostar: false, mass: 12, disc: null }

  test('the whole structure fits the view, star or giant; an unswarmed star keeps its frame', () => {
    const plain = selfTarget(focus)
    expect(plain).toEqual({ basePx: starBasePx(12), ringOuter: 0 })
    for (const giant of [false, true]) {
      const target = selfTarget({ ...focus, giant, swarm: { pair: null } })
      for (const [w, h] of [[480, 300], [427, 267], [640, 400]]) {
        const star = starAt({ designation: '', planets: [], belts: [] }, { base: target.basePx })
        const shell = radiusAt(star, closeFrameZoom(target, w, h))
        expect(shell).toBeCloseTo(closeEndPx(target, w, h) / CORE_SHARE, 6)
        expect(2 * shell).toBeLessThan(0.95 * h)
        expect(shell).toBeGreaterThan(0.3 * h)
        expect(deepEndPx(target, w, h) / CORE_SHARE).toBeLessThanOrEqual(DEEP_MAX_PX + 1e-6)
        expect(closeMaxZoom(target, w, h)).toBeGreaterThan(closeFrameZoom(target, w, h))
      }
    }
  })
})
