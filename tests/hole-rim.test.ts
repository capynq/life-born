import { describe, expect, test } from 'bun:test'
import { CloseHole } from '../src/render/closeHole'
import { discCrossing, discFlux, discOpacity, discView, INCLINATION, orbitTable, R_DISC_OUT, R_TAPER, type DiscHit } from '../src/render/closeHoleOrbit'
import { FIRE } from '../src/render/remnant.constants'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'

/* How sharp the rim may be, per shadow radius, for the disc turning either way [sense +1, sense -1]: 8% over what the approved look (LB-134) measures. A disc cut off hard near its outer edge measures 7 to 50% over these bounds, at every size. */
const SHARPEST_STEP: ReadonlyMap<number, readonly [number, number]> = new Map<number, readonly [number, number]>([
  [12, [0.59, 0.545]],
  [14, [0.415, 0.42]],
  [16, [0.41, 0.375]],
  [20, [0.49, 0.43]],
  [24, [0.305, 0.275]],
  [32, [0.235, 0.201]],
  [48, [0.157, 0.14]],
  [64, [0.11, 0.111]],
])
/* Moments over two turns of the slow clock. */
const TIMES = Array.from({ length: 24 }, (_, k) => 0.6 + k * 0.53)
const DARK_SKIRT = 1

function lum(color: number): number {
  const at = (FIRE as readonly number[]).indexOf(color)
  return at < 0 ? 0 : at + 1
}

/* The row-averaged brightness of each column across the near outer rim of a disc seen at 80 degrees (the axis turned to the right, so the rim runs up the left side), over the stretch where nothing is drawn behind it. */
function rimColumns(size: number, lambda: number, time: number): number[] {
  const W = size * 8 + 40
  const H = size * 6 + 40
  const cx = W / 2
  const cy = H / 2
  const fb = new Framebuffer(W, H)
  fb.clear(C.void)
  new CloseHole().draw(fb, null, { cx, cy, shadowPx: size, lambda, time, axis: 0 })
  const y0 = Math.round(cy - 1.9 * size)
  const y1 = Math.round(cy - 0.9 * size)
  const cols: number[] = []
  for (let x = Math.round(cx - 1.8 * size); x <= cx; x++) {
    let sum = 0
    for (let y = y0; y < y1; y++) {
      sum += lum(fb.pixels[y * W + x])
    }
    cols.push(sum / (y1 - y0))
  }
  return cols
}

/* The largest rise from one column to the next on the way out of the dark, with the drifting gas averaged away over TIMES: a single moment's clumps step far more than the rim does. */
function rimStep(size: number, lambda: number): number {
  const frames = TIMES.map((time) => rimColumns(size, lambda, time))
  const mean = frames[0].map((_, k) => frames.reduce((sum, cols) => sum + cols[k], 0) / frames.length)
  let worst = 0
  for (let k = 1; k < mean.length && mean[k - 1] < DARK_SKIRT; k++) {
    worst = Math.max(worst, mean[k] - mean[k - 1])
  }
  return worst
}

describe('the outer rim of the accretion disc', () => {
  test('the bright inner part keeps its brightness: the flux is untouched up to the taper', () => {
    expect(Math.log10(discFlux(9))).toBeCloseTo(-0.01, 2)
    expect(Math.log10(discFlux(12))).toBeCloseTo(-0.07, 2)
    expect(Math.log10(discFlux(14))).toBeCloseTo(-0.16, 2)
    expect(R_TAPER).toBeGreaterThanOrEqual(14)
  })

  test('log10 flux falls by under 0.6 dex per M all the way to the rim and the rim itself is far below the visible floor', () => {
    let steepest = 0
    for (let r = 10; r + 0.25 <= R_DISC_OUT; r += 0.25) {
      steepest = Math.max(steepest, (Math.log10(discFlux(r)) - Math.log10(discFlux(r + 0.25))) / 0.25)
    }
    expect(steepest).toBeLessThan(0.6)
    expect(Math.log10(discFlux(R_DISC_OUT - 0.01))).toBeLessThan(-2.5)
    expect(Number.isFinite(Math.log10(discFlux(R_DISC_OUT - 0.01)))).toBe(true)
  })

  test('a feeding disc comes out of the dark gently at its near rim, at every size, either way it turns', () => {
    for (const [size, most] of SHARPEST_STEP) {
      for (const [k, lambda] of [1, -1].entries()) {
        expect({ size, lambda, gentle: rimStep(size, lambda) <= most[k] }).toEqual({ size, lambda, gentle: true })
      }
    }
  })

  test('a ray through the thin rim passes on to what lies behind it, and keeps the rim when nothing does', () => {
    const orbits = orbitTable()
    const view = discView(INCLINATION)
    const first: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
    const veiled: DiscHit = { order: 0, r: 0, azimuth: 0, doppler: 0 }
    let passed = 0
    let kept = 0
    for (let a = -26; a <= 26; a += 0.25) {
      for (let beta = -26; beta <= 26; beta += 0.25) {
        if (!discCrossing(orbits, view, a, beta, first) || first.r <= R_TAPER) {
          continue
        }
        expect(discOpacity(first.r)).toBeLessThan(1)
        expect(discCrossing(orbits, view, a, beta, veiled, 0, 3)).toBe(true)
        if (veiled.order !== first.order) {
          passed++
          expect(veiled.order).toBeGreaterThan(first.order)
        } else {
          kept++
          expect(veiled.r).toBe(first.r)
        }
      }
    }
    expect(passed).toBeGreaterThan(20)
    expect(kept).toBeGreaterThan(20)
  })
})
