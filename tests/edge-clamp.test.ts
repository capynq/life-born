import { describe, expect, test } from 'bun:test'
import { clampToFree, type BoxRect } from '../src/render/edgeClamp'

const INSET = { left: 14, top: 14, right: 413, bottom: 226 }
const statsPanel: BoxRect = { left: 5, top: 5, right: 93, bottom: 100 }

describe('edge clamp against HUD boxes', () => {
  test('a point already on free canvas edge stays where it is', () => {
    expect(clampToFree(14, 150, INSET, [statsPanel])).toEqual({ x: 14, y: 150 })
  })

  test('a point under the stats panel slides along the left edge to the nearest free spot below it', () => {
    const p = clampToFree(14, 50, INSET, [statsPanel], 10)
    expect(p).not.toBeNull()
    expect(p!.x).toBeCloseTo(14, 9)
    expect(p!.y).toBeGreaterThanOrEqual(100 + 10 - 1e-9)
    expect(p!.y).toBeLessThan(110 + 2)
  })

  test('the nearest free spot is chosen in either direction along the perimeter', () => {
    const p = clampToFree(14, 100, INSET, [{ left: 0, top: 80, right: 40, bottom: 160 }], 0)
    expect(p).not.toBeNull()
    expect(p!.x).toBeCloseTo(14, 9)
    expect(p!.y).toBeCloseTo(79, 0)
  })

  test('a fully blocked edge returns null so the marker hides', () => {
    const wall: BoxRect = { left: 0, top: 0, right: 427, bottom: 240 }
    expect(clampToFree(14, 100, INSET, [wall])).toBeNull()
  })

  test('the pad keeps the marker clear of a box it only just touches', () => {
    const near: BoxRect = { left: 0, top: 0, right: 30, bottom: 118 }
    const plain = clampToFree(14, 120, INSET, [near], 0)
    const padded = clampToFree(14, 120, INSET, [near], 10)
    expect(plain).toEqual({ x: 14, y: 120 })
    expect(padded!.y).toBeGreaterThan(120)
  })
})
