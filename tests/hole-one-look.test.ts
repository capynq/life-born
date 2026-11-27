import { describe, expect, test } from 'bun:test'
import { CloseHole, DEFAULT_AXIS } from '../src/render/closeHole'
import { HOLE_LADDER, HoleLadder, LENS_BAND, PUMP_CELLS, rungIndexFor } from '../src/render/closeHoleLadder'
import { buildHoleTable, HoleTableBuild } from '../src/render/closeHoleTable'
import { INCLINATION } from '../src/render/closeHoleOrbit'
import { drawSelf, holeStarShare } from '../src/render/closeSelfDraw'
import type { SelfFocus, SelfScene } from '../src/render/closeSelfTypes'
import { SelfRigs } from '../src/render/closeSelfRigs'
import { Framebuffer } from '../src/render/framebuffer'
import { DETAIL_CAP, LOD_TABLES, tierOf } from '../src/render/lod'
import { C } from '../src/render/palette'
import { MapHoles } from '../src/render/sceneHoles'
import { renderStar, starLook, STAR_PORTRAIT_ART } from '../src/ui/starPortrait'
import { Kind } from '../src/sim/bodies'

const W = 200
const H = 120
const CX = 100
const CY = 60

function fnv(bytes: Uint8Array): string {
  let h = 0x811c9dc5
  for (const b of bytes) {
    h = Math.imul(h ^ b, 0x01000193) >>> 0
  }
  return h.toString(16)
}

function drawHole(r: number, lambda: number, jet = 0, lens = true): Framebuffer {
  const fb = new Framebuffer(W, H)
  fb.clear(C.void)
  new CloseHole().draw(fb, null, { cx: CX, cy: CY, shadowPx: r, lambda, time: 0.6, axis: DEFAULT_AXIS + 0.5, jet, lens })
  return fb
}

function litPixels(fb: Framebuffer): number {
  let n = 0
  for (let k = 0; k < fb.pixels.length; k++) {
    if (fb.pixels[k] !== C.void) {
      n++
    }
  }
  return n
}

function reach(fb: Framebuffer): number {
  let far = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fb.pixels[y * W + x] !== C.void) {
        far = Math.max(far, Math.hypot(x + 0.5 - CX, y + 0.5 - CY))
      }
    }
  }
  return far
}

describe('the size ladder', () => {
  test('a table built in row slices is the table built in one pass', () => {
    const whole = buildHoleTable(6, INCLINATION)
    const run = new HoleTableBuild(6, INCLINATION)
    let slices = 0
    while (!run.step(300)) {
      slices++
    }
    expect(slices).toBeGreaterThan(10)
    const sliced = run.take()
    expect(sliced.w).toBe(whole.w)
    expect(sliced.h).toBe(whole.h)
    expect(Buffer.compare(Buffer.from(sliced.cover.buffer), Buffer.from(whole.cover.buffer))).toBe(0)
    expect(Buffer.compare(Buffer.from(sliced.logP.buffer), Buffer.from(whole.logP.buffer))).toBe(0)
    expect(Buffer.compare(Buffer.from(sliced.azi.buffer), Buffer.from(whole.azi.buffer))).toBe(0)
  })

  test('a radius samples the next rung up, the largest rung for anything beyond it', () => {
    expect(HOLE_LADDER[rungIndexFor(0.4)]).toBe(1)
    expect(HOLE_LADDER[rungIndexFor(1)]).toBe(1)
    expect(HOLE_LADDER[rungIndexFor(1.4)]).toBe(2)
    expect(HOLE_LADDER[rungIndexFor(4)]).toBe(4)
    expect(HOLE_LADDER[rungIndexFor(4.01)]).toBe(6)
    expect(HOLE_LADDER[rungIndexFor(13)]).toBe(16)
    expect(HOLE_LADDER[rungIndexFor(24)]).toBe(24)
    expect(HOLE_LADDER[rungIndexFor(60)]).toBe(64)
    expect(HOLE_LADDER[rungIndexFor(96)]).toBe(64)
  })

  test('a deferred ladder builds a bounded slice per pump, smallest rung first, and draws with the nearest built rung meanwhile', () => {
    const ladder = new HoleLadder()
    ladder.deferred = true
    ladder.want(1)
    expect(ladder.pending).toBe(true)
    let pumps = 0
    while (ladder.pump(PUMP_CELLS)) {
      pumps++
      expect(pumps).toBeLessThan(10)
    }
    expect(ladder.has(0) && ladder.has(1) && !ladder.has(2)).toBe(true)
    expect(ladder.best(4).table.size).toBe(2)
    ladder.wantAll()
    let frames = 0
    while (ladder.pump(PUMP_CELLS)) {
      frames++
    }
    expect(frames).toBeGreaterThan(8)
    expect(HOLE_LADDER.every((_, k) => ladder.has(k))).toBe(true)
    expect(ladder.best(5).table.size).toBe(8)
    const exact = new HoleLadder()
    expect(exact.best(2).table.size).toBe(3)
  })
})

describe('one hole look from a dot to the close-up', () => {
  test('under the lens band a hole is its shadow and photon ring, at least a pixel, however hard it feeds; the lens look dithers in over the band', () => {
    for (const r of [0.1, 0.3, 0.55]) {
      expect(reach(drawHole(r, 0.3, 1))).toBeLessThan(2.5)
    }
    expect(reach(drawHole(LENS_BAND[1] + 1, 0.3))).toBeGreaterThan(3 * (LENS_BAND[1] + 1))
    const counts = [0.55, 0.65, 0.75, 0.85, 1, 1.15].map((r) => litPixels(drawHole(r, 0.3)))
    for (let k = 1; k < counts.length; k++) {
      expect(counts[k]).toBeGreaterThanOrEqual(counts[k - 1])
    }
    expect(counts[2]).toBeGreaterThan(counts[0])
    expect(counts[2]).toBeLessThan(counts[5])
  })

  test('from the lens band on (a quiet ring from 4 px, a pixel ring below), growing in small steps never doubles or halves what is drawn, past the top rung too', () => {
    for (const [lambda, from] of [[0, 4], [0.3, LENS_BAND[1]]]) {
      let last = litPixels(drawHole(from, lambda))
      for (let r = from * 1.0625; r <= 96; r = Math.max(r * 1.0625, r + 0.25)) {
        const now = litPixels(drawHole(r, lambda))
        expect(now / last).toBeLessThan(1.8)
        expect(now / last).toBeGreaterThan(0.55)
        last = now
      }
    }
  })

  test('a quiet hole is a visible rim at every size, and a feeding one is lit at its photon ring', () => {
    for (const r of [1, 2, 3, 5, 8, 12, 24]) {
      expect(litPixels(drawHole(r, 0))).toBeGreaterThan(2)
    }
    expect(litPixels(drawHole(2, 0.3))).toBeGreaterThan(litPixels(drawHole(2, 0)) - 1)
  })

  test('the map, the close-up and a hole drawn directly give the same pixels at the same radius, facts and time', () => {
    const r = 5
    const direct = drawHole(r, 0.3, 0)
    const map = new Framebuffer(W, H)
    map.clear(C.void)
    const holes = new MapHoles()
    holes.begin()
    holes.add(map, CX, CY, r, 0.3, false, DEFAULT_AXIS + 0.5)
    holes.flush(map, 0.6, DETAIL_CAP)
    expect(Buffer.compare(Buffer.from(map.pixels), Buffer.from(direct.pixels))).toBe(0)

    const rigs = new SelfRigs()
    const focus = { kind: 'hole', id: 1, mass: 300, age: 0, giant: false, protostar: false, omega: 0, periodS: Infinity, pulsar: false, beam: 0, lambda: 0.3, jet: false, wind: false, axis: DEFAULT_AXIS + 0.5, disc: null, companion: null, rogue: null } as SelfFocus
    const scene: SelfScene = { focus, cx: CX, cy: CY, r, realTime: 0.6, rigs, fade: 1, viewLon: 0 }
    const self = new Framebuffer(W, H)
    self.clear(C.void)
    drawSelf(self, scene, null)
    expect(Buffer.compare(Buffer.from(self.pixels), Buffer.from(direct.pixels))).toBe(0)
  })

  test('holes beyond the detail cap keep the small look, the cap goes to the biggest nearest feeding ones', () => {
    const fb = new Framebuffer(W * 3, H)
    fb.clear(C.void)
    const holes = new MapHoles()
    holes.begin()
    for (let k = 0; k < 5; k++) {
      holes.add(fb, 60 + k * 120, CY, 5 - k * 0.2, 0.3, false, DEFAULT_AXIS)
    }
    holes.flush(fb, 0, 2)
    const wide = (x: number): number => {
      let n = 0
      for (let y = 0; y < H; y++) {
        for (let dx = -20; dx <= 20; dx++) {
          if (Math.abs(dx) > 7 && fb.pixels[y * fb.width + x + dx] !== C.void) {
            n++
          }
        }
      }
      return n
    }
    const discs = [0, 1, 2, 3, 4].map((k) => wide(60 + k * 120) > 0)
    expect(discs.filter(Boolean).length).toBe(2)
    expect(MapHoles.capLeft(undefined)).toBe(DETAIL_CAP)
  })

  test('the hole follows the same dot, disc, detail table as the other bodies, and the bent star layer thickens with its size', () => {
    expect(tierOf('hole', 0.2)).toBe('dot')
    expect(tierOf('hole', 0.4)).toBe('disc')
    expect(tierOf('hole', LENS_BAND[0])).toBe('detail')
    expect(LOD_TABLES.hole.detail).toBe(LENS_BAND[0])
    const share = (r: number): number => holeStarShare({ r } as SelfScene)
    expect(share(7)).toBe(0)
    expect(share(12)).toBeGreaterThan(0)
    expect(share(12)).toBeLessThan(1)
    expect(share(24)).toBe(1)
  })

  test('pins: the hole at map, ladder and close-up sizes, quiet, feeding and jetting', () => {
    const sizes = [1, 2, 3, 4, 5, 6, 8, 12, 16, 24]
    const sums: Record<string, string> = {}
    for (const [name, lambda, jet] of [['quiet', 0, 0], ['flow', 0.001, 0], ['hot', 0.3, 0], ['jet', 0.3, 1]] as const) {
      sums[name] = sizes.map((r) => fnv(drawHole(r, lambda, jet).pixels)).join(',')
    }
    expect(sums).toEqual(HOLE_LADDER_PIN)
  })

  test('the card portrait is the same renderer: quiet is a dark disc in a whole warm ring over a lensed sky, feeding adds the lit disc (LB-127)', () => {
    const portrait = (lambda: number): Uint8ClampedArray => {
      const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
      renderStar(starLook(Kind.BlackHole, 0, 300, 0, lambda), px)
      return px
    }
    const warm = (px: Uint8ClampedArray): number => {
      let n = 0
      for (let i = 0; i < px.length; i += 4) {
        n += px[i + 3] > 0 && px[i] > px[i + 2] + 24 ? 1 : 0
      }
      return n
    }
    const cool = (px: Uint8ClampedArray): number => {
      let n = 0
      for (let i = 0; i < px.length; i += 4) {
        n += px[i + 3] > 0 && px[i + 2] > px[i] + 8 ? 1 : 0
      }
      return n
    }
    const quiet = portrait(0)
    const c = STAR_PORTRAIT_ART / 2
    const at = (x: number, y: number): number => (Math.floor(y) * STAR_PORTRAIT_ART + Math.floor(x)) * 4
    expect(quiet[at(c, c)] + quiet[at(c, c) + 1] + quiet[at(c, c) + 2]).toBeLessThan(40)
    const radius = starLook(Kind.BlackHole, 0, 300, 0, 0).radius * (STAR_PORTRAIT_ART / 48)
    let ring = 0
    for (let k = 0; k < 64; k++) {
      const t = (k / 64) * 2 * Math.PI
      const o = at(c + Math.cos(t) * radius, c + Math.sin(t) * radius)
      ring += quiet[o + 3] > 0 && quiet[o] > quiet[o + 2] ? 1 : 0
    }
    expect(ring).toBeGreaterThan(48)
    expect(cool(quiet)).toBeGreaterThan(40)
    expect(warm(portrait(0.3))).toBeGreaterThan(warm(quiet) * 2)
    expect(starLook(Kind.BlackHole, 0, 300, 0, 0.3).radius).toBeLessThan(starLook(Kind.BlackHole, 0, 300, 0, 0).radius)
  })
})

const HOLE_LADDER_PIN: Record<string, string> = {
  flow: '987a9686,b7f661fe,bfa00339,64e3d652,b90e8bf2,79df9d49,71ab51d3,7e44d9d6,f9428728,80319c0a',
  hot: '2f152c09,17129da7,7ac60e68,6dd5ac2b,f252cb8f,85eeaaaf,1c55b340,dc277a0,492a3cb6,70e7237a',
  jet: '27ef6e01,59ec495e,eaf31617,8c3d5811,d9d9797c,a9a2344b,b9769dff,446f7bb1,2a9ff432,6c90c064',
  quiet: '26a6db51,f191ec60,51044724,730d2613,bd9ee170,de8fe0bf,fbb22d2f,4aa94be4,2278b50c,33087c7d',
}
