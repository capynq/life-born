import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { drawPairGround, drawPairStars, type PairPicture } from '../src/render/pairDraw'
import { newPairMotion, pairDrawnInto } from '../src/render/pairMotion'
import { ENVELOPE_BAKE, ENVELOPE_INKS, PAIR_PATH_INK, PAIR_TRAIL_HOT_INK, PAIR_TRAIL_INK } from '../src/render/pairPath.constants'
import type { PairDisplay } from '../src/systems/pairDisplay'
import { emptyPlaces } from '../src/systems/pairOrbit'
import { pairStarOf } from '../src/systems/pairStars'

const [W, H] = [240, 160]
const LINE: ReadonlySet<number> = new Set([PAIR_PATH_INK, PAIR_TRAIL_INK, PAIR_TRAIL_HOT_INK])

function pair(over: Partial<PairDisplay> = {}): PairDisplay {
  return { regime: 'mid', stage: 'pair', mA: 14, mB: 5, sep: 3, lum: 1, lightMass: 14, a0: 3, e: 0.5, omega: 0.7, m0: 1.1, ...over }
}

function picture(p: PairDisplay, ppw: number, mean = 0): PairPicture {
  const motion = newPairMotion(p, 0, true)
  motion.mean = mean
  const discs = { a: 4.5, b: 3.5, giant: false }
  const body = { age: 900, life: 0.4, giant: false }
  return { id: 7, pair: p, motion, cx: W / 2, cy: H / 2, ppw, stars: [pairStarOf(p, 0, body), pairStarOf(p, 1, body)], discs, places: pairDrawnInto(emptyPlaces(), motion, p, ppw, discs), realTime: 3, dim: 1 }
}

function count(fb: Framebuffer, inks: ReadonlySet<number>): number {
  return fb.pixels.reduce((n, ink) => n + (inks.has(ink) ? 1 : 0), 0)
}

describe('a drawn pair', () => {
  test('both stars stand where their places say, and the paths lead to them', () => {
    for (const mean of [0, 1.5, 3]) {
      const p = picture(pair(), 90, mean)
      const fb = new Framebuffer(W, H)
      drawPairGround(fb, p, 1)
      expect(count(fb, LINE)).toBeGreaterThan(60)
      drawPairStars(fb, p)
      for (const [x, y] of [[p.places.ax, p.places.ay], [p.places.bx, p.places.by]]) {
        expect(fb.get(Math.round(W / 2 + x * 90), Math.round(H / 2 + y * 90))).not.toBe(C.void)
      }
    }
  })

  test('a pair that stands lights its whole path', () => {
    const p = picture(pair(), 90)
    const [turning, still] = [new Framebuffer(W, H), new Framebuffer(W, H)]
    drawPairGround(turning, p, 1)
    p.motion.run = 0
    drawPairGround(still, p, 1)
    expect(count(still, new Set([PAIR_TRAIL_INK]))).toBeGreaterThan(3 * count(turning, new Set([PAIR_TRAIL_INK])))
  })

  test('paths lie only on the dim ground', () => {
    const fb = new Framebuffer(W, H)
    fb.clear(C.white)
    drawPairGround(fb, picture(pair(), 90), 1)
    expect(count(fb, LINE)).toBe(0)
  })

  test('an envelope holds both stars and leaves the rest of the sky, and falling gas joins the two', () => {
    const inks = new Set<number>(ENVELOPE_INKS)
    const sunk = picture(pair({ regime: 'close', stage: 'commonEnvelope', a0: 0.06, sep: 0.02, e: 0 }), 300)
    const fb = new Framebuffer(W, H)
    /* Its picture is made in slices. */
    for (let k = 0; k < ENVELOPE_BAKE.size / ENVELOPE_BAKE.rows; k++) {
      fb.clear(C.void)
      drawPairStars(fb, sunk)
    }
    expect(count(fb, inks)).toBeGreaterThan(100)
    expect(fb.get(4, 4)).toBe(C.void)
    const fed = picture(pair({ regime: 'close', stage: 'accreting', mA: 2, mB: 6, a0: 0.06, sep: 0.02, e: 0 }), 300)
    const gas = new Framebuffer(W, H)
    drawPairStars(gas, fed)
    const { ax, ay, bx, by } = fed.places
    let lit = 0
    for (let k = 1; k < 20; k++) {
      const [x, y] = [W / 2 + (bx + ((ax - bx) * k) / 20) * 300, H / 2 + (by + ((ay - by) * k) / 20) * 300]
      for (let w = -4; w <= 4; w++) {
        if (gas.get(x + w * (ay - by) * 10, y - w * (ax - bx) * 10) !== C.void) {
          lit++
          break
        }
      }
    }
    expect(lit).toBeGreaterThan(16)
  })
})
