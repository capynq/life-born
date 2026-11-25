import { describe, expect, test } from 'bun:test'
import { CloseHole } from '../src/render/closeHole'
import { discCrossing, discFlux, discOpacity, discView, INCLINATION, orbitTable, R_DISC_OUT, R_TAPER, type DiscHit } from '../src/render/closeHoleOrbit'
import { HOT_RAMP } from '../src/render/closeHoleShade'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'

const LADDER_SIZES = [12, 16, 24]

function lum(color: number): number {
  const at = (HOT_RAMP as readonly number[]).indexOf(color)
  return at < 0 ? 0 : at + 1
}

/* The largest change of the row-averaged brightness between neighbouring columns across the near outer rim of a disc seen at 80 degrees (the axis turned to the right, so the rim runs up the left side), over the stretch where nothing is drawn behind it. */
function rimStep(size: number, lambda: number): number {
  const W = size * 8 + 40
  const H = size * 6 + 40
  const cx = W / 2
  const cy = H / 2
  const fb = new Framebuffer(W, H)
  fb.clear(C.void)
  new CloseHole().draw(fb, null, { cx, cy, shadowPx: size, lambda, time: 0.6, axis: 0 })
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
  const peak = Math.max(...cols)
  let worst = 0
  for (let k = 1; k < cols.length && cols[k - 1] < 0.9 * peak; k++) {
    worst = Math.max(worst, Math.abs(cols[k] - cols[k - 1]))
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

  test('a feeding disc fades over several pixels at its near rim at 12, 16 and 24 px instead of ending in one step', () => {
    for (const size of LADDER_SIZES) {
      expect(rimStep(size, 1)).toBeLessThan(1.5)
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
