import { describe, expect, test } from 'bun:test'
import { drawCloser, prepareCloser, reframeCloser, resolveCloser, type CloserScene } from '../src/render/closer/draw'
import { docksOf } from '../src/render/closer/edges'
import { CORE_FRAME, type CloserFrame } from '../src/render/closer/frame'
import { GROUND } from '../src/render/closer/ground'
import { layLots } from '../src/render/closer/layers'
import { sampleCity } from '../src/render/closer/sample'
import { CAUSE, VIEW_H, VIEW_W, type CloserCity } from '../src/render/closer/types'
import { ERA, PURPOSE } from '../src/systems/world/config'

/* A city picture larger than its core (closer/frame.ts): the town is the same in every window, the land goes on to the picture's edges, and a window can change size inside a city. */
const WIDE: CloserFrame = { w: 430, h: 190, ox: 90, oy: 14 }
const CITIES: [string, CloserCity][] = [
  ['port', sampleCity(0, ERA.space, PURPOSE.port)],
  ['capital', sampleCity(1, ERA.mega, PURPOSE.capital)],
  ['shelf', sampleCity(3, ERA.mega, PURPOSE.port)],
  ['deepglow', sampleCity(4, ERA.mega, PURPOSE.capital)],
  ['war ruin', sampleCity(0, ERA.interstellar, PURPOSE.capital, { cause: CAUSE.war, ruinAge: 1e7 })],
  ['drowned', sampleCity(0, ERA.industrial, PURPOSE.port, { cause: CAUSE.drowned, ruinAge: 1e7 })],
  ['iced', sampleCity(0, ERA.kingdoms, PURPOSE.farming, { cause: CAUSE.iced, ruinAge: 1e7 })],
]

function coreOf(s: CloserScene): Uint8Array {
  const { w, ox, oy } = s.frame
  const out = new Uint8Array(VIEW_W * VIEW_H)
  for (let y = 0; y < VIEW_H; y++) {
    out.set(s.pix.data.subarray((y + oy) * w + ox, (y + oy) * w + ox + VIEW_W), y * VIEW_W)
  }
  return out
}

/* The share of a rectangle of the picture that holds each role, as the number of different roles in it. */
function rolesIn(s: CloserScene, x0: number, x1: number): Set<number> {
  const seen = new Set<number>()
  for (let y = 0; y < s.frame.h; y++) {
    for (let x = x0; x < x1; x++) {
      seen.add(s.pix.data[y * s.frame.w + x])
    }
  }
  return seen
}

describe('a picture larger than its core', () => {
  test('the plan and the lots do not move, and the core draws the same pixels but for a few at its rim', () => {
    for (const [name, city] of CITIES) {
      const a = prepareCloser(city)
      const b = prepareCloser(city, () => WIDE)
      expect([b.plan.cx, b.plan.cy, Array.from(b.plan.x), Array.from(b.plan.y)]).toEqual([a.plan.cx, a.plan.cy, Array.from(a.plan.x), Array.from(a.plan.y)])
      drawCloser(a, city, 0)
      drawCloser(b, city, 0)
      expect(Array.from(b.layers.status)).toEqual(Array.from(a.layers.status))
      expect(b.pix.data.length).toBe(WIDE.w * WIDE.h)
      const [p, q] = [coreOf(a), coreOf(b)]
      let moved = 0
      for (let i = 0; i < p.length; i++) {
        moved += p[i] !== q[i] ? 1 : 0
      }
      expect({ name, same: moved / p.length < 0.012 }).toEqual({ name, same: true })
    }
  })

  test('the land goes on round the core: every pixel is drawn, with the same kind of ground on both sides of the seam', () => {
    for (const [name, city] of CITIES) {
      const s = prepareCloser(city, () => WIDE)
      const { w, h, ox } = s.frame
      s.pix.data.fill(254)
      drawCloser(s, city, 0)
      expect(s.pix.data.includes(254)).toBe(false)
      expect(s.pix.data.includes(255)).toBe(false)
      expect({ name, sides: rolesIn(s, 0, ox).size > 2 && rolesIn(s, ox + VIEW_W, w).size > 2 }).toEqual({ name, sides: true })
      const out = new Uint8Array(w * h * 4)
      resolveCloser(s, city, 0.5, out)
      for (let i = 3; i < out.length; i += 4) {
        expect(out[i]).toBe(255)
      }
    }
  })

  test('a window that changes size inside a city draws as if it had opened at that size', () => {
    for (const [, city] of CITIES) {
      const s = prepareCloser(city)
      drawCloser(s, city, 1)
      reframeCloser(s, city, WIDE)
      const fresh = prepareCloser(city, () => WIDE)
      expect(Buffer.compare(drawCloser(s, city, 2), drawCloser(fresh, city, 2))).toBe(0)
      reframeCloser(s, city, CORE_FRAME)
      expect(Buffer.compare(drawCloser(s, city, 2), drawCloser(prepareCloser(city), city, 2))).toBe(0)
    }
  })

  test('a river does not stop in a field: it runs to the edge of the picture', () => {
    const city = sampleCity(0, ERA.villages, PURPOSE.capital, { size: 0, peak: 0 })
    const s = prepareCloser(city, () => ({ w: VIEW_W + 120, h: VIEW_H + 120, ox: 60, oy: 60 }))
    let top = 0
    for (let x = 0; x < s.frame.w; x++) {
      top += s.ground.kind[x] === GROUND.river ? 1 : 0
    }
    expect(top).toBeGreaterThan(0)
  })
})

describe('piers on very watery sites', () => {
  test('a pier leaves from land, or is not built, with water nearly or quite all round the town', () => {
    let feet = 0
    for (const water of [0.85, 1]) {
      for (const family of [0, 1, 2]) {
        for (const era of [ERA.villages, ERA.kingdoms, ERA.industrial, ERA.mega]) {
          for (const purpose of [PURPOSE.port, PURPOSE.industry, PURPOSE.capital]) {
            for (let k = 0; k < 6; k++) {
              const base = sampleCity(family, era, purpose, { size: 160, peak: 160 })
              const city = { ...base, seed: base.seed + k, site: { ...base.site, key: base.site.key + k, water: new Float32Array(base.site.water.length).fill(water) } }
              const s = prepareCloser(city)
              layLots(city, s.plan, s.core, s.layers)
              for (const [x, y] of docksOf(s, city, era)?.feet ?? []) {
                let dry = 0
                for (let j = -1; j <= 1; j++) {
                  for (let i = -1; i <= 1; i++) {
                    dry += s.core.kind[(y + j) * VIEW_W + x + i] > GROUND.shallow ? 1 : 0
                  }
                }
                expect(dry).toBeGreaterThan(0)
                feet++
              }
            }
          }
        }
      }
    }
    expect(feet).toBeGreaterThan(50)
  })
})
