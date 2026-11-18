import { describe, expect, test } from 'bun:test'
import { drawEdgeChevron, edgeCrossing } from '../src/render/pairs'
import { Framebuffer } from '../src/render/framebuffer'

const L = 0
const T = 0
const R = 200
const B = 100

describe('edgeCrossing', () => {
  test('a companion inside the view gets no edge mark', () => {
    expect(edgeCrossing(50, 50, 120, 60, L, T, R, B)).toBeNull()
    expect(edgeCrossing(50, 50, R, B, L, T, R, B)).toBeNull()
  })

  test('each side yields the boundary point toward the companion', () => {
    const right = edgeCrossing(50, 50, 300, 50, L, T, R, B)
    expect(right).toEqual({ x: R, y: 50, dx: 1, dy: 0 })
    const left = edgeCrossing(50, 50, -100, 50, L, T, R, B)
    expect(left?.x).toBeCloseTo(L)
    expect(left?.y).toBeCloseTo(50)
    expect(left?.dx).toBeCloseTo(-1)
    const top = edgeCrossing(100, 50, 100, -200, L, T, R, B)
    expect(top?.x).toBeCloseTo(100)
    expect(top?.y).toBeCloseTo(T)
    expect(top?.dy).toBeCloseTo(-1)
    const bottom = edgeCrossing(100, 50, 100, 400, L, T, R, B)
    expect(bottom?.y).toBeCloseTo(B)
    expect(bottom?.dy).toBeCloseTo(1)
  })

  test('a diagonal exit through a corner lands on the corner', () => {
    const corner = edgeCrossing(100, 50, 400, 200, L, T, R, B)
    expect(corner?.x).toBeCloseTo(R)
    expect(corner?.y).toBeCloseTo(B)
    const len = Math.hypot(corner?.dx ?? 0, corner?.dy ?? 0)
    expect(len).toBeCloseTo(1)
  })

  test('a star off screen still gives the exit point on the side facing the companion', () => {
    const hit = edgeCrossing(-100, 50, 300, 50, L, T, R, B)
    expect(hit?.x).toBeCloseTo(R)
    expect(hit?.y).toBeCloseTo(50)
  })

  test('a line that misses the view gives no mark, and a zero vector gives none', () => {
    expect(edgeCrossing(-100, -100, -50, -200, L, T, R, B)).toBeNull()
    expect(edgeCrossing(-10, -10, -10, -10, L, T, R, B)).toBeNull()
  })
})

describe('drawEdgeChevron', () => {
  test('draws a small mark at the edge point', () => {
    const fb = new Framebuffer(20, 20)
    drawEdgeChevron(fb, { x: 15, y: 10, dx: 1, dy: 0 }, 23, 1)
    const lit = Array.from(fb.pixels).filter((v) => v === 23).length
    expect(lit).toBeGreaterThan(0)
    expect(lit).toBeLessThan(20)
    expect(fb.pixels[10 * 20 + 15]).toBe(23)
  })
})
