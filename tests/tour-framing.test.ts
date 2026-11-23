import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { starsInView, TOUR_MIN_STARS_IN_VIEW, type FramingCamera, type FramingFrame } from '../src/app/tourFraming'

const camera: FramingCamera = {
  x: 0,
  y: 0,
  viewW: 400,
  viewH: 200,
  worldToScreenX: (x) => 200 + x,
  worldToScreenY: (y) => 100 + y,
}

function frame(stars: { id: number; x: number; y: number; kind?: number }[], period = 0): FramingFrame {
  return {
    count: stars.length,
    kind: stars.map((s) => s.kind ?? Kind.Star),
    id: stars.map((s) => s.id),
    x: stars.map((s) => s.x),
    y: stars.map((s) => s.y),
    period,
  }
}

describe('what the idle tour checks after a landing', () => {
  test('counts the member stars inside the view and nothing else', () => {
    const f = frame([
      { id: 1, x: 10, y: 10 },
      { id: 2, x: -150, y: 50 },
      { id: 3, x: 500, y: 0 },
      { id: 4, x: 20, y: 20 },
      { id: 5, x: 0, y: 0, kind: Kind.WhiteDwarf },
      { id: 6, x: 30, y: 30 },
    ])
    expect(starsInView(f, new Set([1, 2, 3, 5]), camera, 10)).toBe(2)
    expect(starsInView(f, new Set([1, 2, 3, 4, 5, 6]), camera, 10)).toBe(4)
  })

  test('stops counting at the threshold', () => {
    const f = frame(Array.from({ length: 20 }, (_, k) => ({ id: k, x: k, y: 0 })))
    expect(starsInView(f, new Set(f.id as number[]), camera)).toBe(TOUR_MIN_STARS_IN_VIEW)
  })

  test('a star on another periodic image of the box counts where the camera sees it', () => {
    const period = 1000
    const f = frame([
      { id: 1, x: 990, y: 5 },
      { id: 2, x: 995, y: 5 },
      { id: 3, x: 5, y: 995 },
    ], period)
    const members = new Set([1, 2, 3])
    expect(starsInView(f, members, camera, 10)).toBe(3)
    expect(starsInView(f, members, { ...camera, x: 500, worldToScreenX: (x) => 200 + x - 500 }, 10)).toBe(0)
  })

  test('a view over empty sky, where the galaxy has drifted or its stars are gone, finds none', () => {
    const f = frame([
      { id: 1, x: 900, y: 0 },
      { id: 2, x: -800, y: 40 },
    ])
    expect(starsInView(f, new Set([1, 2]), camera, 10)).toBe(0)
  })
})
