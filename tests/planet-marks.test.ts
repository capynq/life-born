import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { Camera } from '../src/render/camera'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import { HabitabilityCache, type StarFrame, type SystemSummary } from '../src/render/planetOverlay'
import { MARK_MAX_DOTS, MARK_MIN_ZOOM, drawPlanetMarks, markAngle, markOrbitPx } from '../src/render/planetMarks'
import type { BodyView } from '../src/render/view'

const STAR = 7

interface Drawn {
  dots: number
  green: number
}

function draw(summary: SystemSummary, opts: { zoom?: number; hiddenId?: number; realTime?: number } = {}): Drawn {
  const cache = new HabitabilityCache(() => summary)
  const frame: StarFrame = {
    count: 1,
    kind: Uint8Array.from([Kind.Star]),
    id: Uint32Array.from([STAR]),
    mass: Float32Array.from([12]),
    x: Float64Array.from([0]),
    y: Float64Array.from([0]),
  }
  cache.refresh(frame, 0)
  const camera = new Camera()
  camera.setView(80, 80)
  camera.zoom = opts.zoom ?? 1
  const view: BodyView = {
    count: 1,
    kind: Uint8Array.from([Kind.Star]),
    x: Float64Array.from([0]),
    y: Float64Array.from([0]),
    radius: Float64Array.from([1]),
    id: Uint32Array.from([STAR]),
  }
  const fb = new Framebuffer(80, 80)
  fb.clear(C.void)
  drawPlanetMarks(fb, view, camera, cache, 1, { realTime: opts.realTime ?? 0, hiddenId: opts.hiddenId })
  let dots = 0
  let green = 0
  for (const p of fb.pixels) {
    if (p !== C.void) dots++
    if (p === C.grass) green++
  }
  return { dots, green }
}

describe('planet marks', () => {
  test('a star with 2 planets shows 2 dots', () => {
    expect(draw({ planets: 2, habitable: 0, bestIndex: -1 }).dots).toBe(2)
  })

  test('at most 3 dots', () => {
    const drawn = draw({ planets: 9, habitable: 0, bestIndex: -1 })
    expect(drawn.dots).toBe(MARK_MAX_DOTS)
    expect(drawn.dots).toBeLessThanOrEqual(3)
  })

  test('a habitable world adds one green dot', () => {
    const one = draw({ planets: 1, habitable: 1, bestIndex: 0 })
    expect(one.dots).toBe(1)
    expect(one.green).toBe(1)
    const two = draw({ planets: 2, habitable: 1, bestIndex: 0 })
    expect(two.dots).toBe(2)
    expect(two.green).toBe(1)
    expect(draw({ planets: 2, habitable: 0, bestIndex: -1 }).green).toBe(0)
  })

  test('no marks when zoomed out past galaxy scale', () => {
    expect(draw({ planets: 3, habitable: 1, bestIndex: 0 }, { zoom: MARK_MIN_ZOOM / 2 }).dots).toBe(0)
    expect(draw({ planets: 3, habitable: 1, bestIndex: 0 }, { zoom: MARK_MIN_ZOOM }).dots).toBe(3)
  })

  test('no marks on the followed system', () => {
    expect(draw({ planets: 3, habitable: 1, bestIndex: 0 }, { hiddenId: STAR }).dots).toBe(0)
    expect(draw({ planets: 3, habitable: 1, bestIndex: 0 }, { hiddenId: STAR + 1 }).dots).toBe(3)
  })

  test('dots move slowly: at most 1 pixel per frame at 60 fps', () => {
    for (let orbit = 1; orbit <= 200; orbit++) {
      for (let k = 0; k < MARK_MAX_DOTS; k++) {
        for (const t of [0, 3.7, 120.25]) {
          const a0 = markAngle(STAR, k, MARK_MAX_DOTS, orbit, t)
          const a1 = markAngle(STAR, k, MARK_MAX_DOTS, orbit, t + 1 / 60)
          expect(Math.abs(a1 - a0) * orbit).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  test('dots orbit 2 to 4 pixels outside the star edge', () => {
    for (let k = 0; k < MARK_MAX_DOTS; k++) {
      for (const starPx of [1, 5, 30]) {
        const gap = markOrbitPx(STAR, k, starPx) - starPx
        expect(gap).toBeGreaterThanOrEqual(2)
        expect(gap).toBeLessThanOrEqual(4)
      }
    }
  })
})
