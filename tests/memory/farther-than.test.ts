import { describe, expect, test } from 'bun:test'
import { fartherThan } from '../../src/render/period'

/* The same numbers each run. */
function draws(seed: number): () => number {
  let s = seed
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 0x100000000
  }
}

describe('fartherThan answers as Math.hypot does', () => {
  test('on, just inside and just outside the limit', () => {
    const rnd = draws(7)
    const wrong: number[][] = []
    for (let i = 0; i < 20000; i++) {
      const angle = rnd() * Math.PI * 2
      const r = rnd() * 10 ** (rnd() * 8 - 3)
      const dx = Math.cos(angle) * r
      const dy = Math.sin(angle) * r
      const exact = Math.hypot(dx, dy)
      for (const limit of [exact, exact * (1 - 1e-15), exact * (1 + 1e-15), exact * (1 - 1e-6), exact * (1 + 1e-6), rnd() * r * 2]) {
        if (fartherThan(dx, dy, limit) !== exact > limit) {
          wrong.push([dx, dy, limit])
        }
      }
    }
    expect(wrong).toEqual([])
  })

  test('at zero, below zero, at no limit and with no number', () => {
    const values = [0, -0, 1e-200, 3, -4, Infinity, -Infinity, NaN]
    const limits = [0, -1, 1e-200, 5, Infinity, NaN]
    for (const dx of values) {
      for (const dy of values) {
        for (const limit of limits) {
          expect(fartherThan(dx, dy, limit)).toBe(Math.hypot(dx, dy) > limit)
        }
      }
    }
  })
})
