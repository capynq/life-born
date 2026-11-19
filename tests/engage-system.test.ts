import { describe, expect, test } from 'bun:test'
import { SYSTEM_ORBIT_ALPHA, systemStarRadiusPx } from '../src/render/planets'
import { galaxyBorderFade } from '../src/render/scene'

describe('system star size', () => {
  test('the disc grows with mass in whole pixels and is capped at six', () => {
    expect(systemStarRadiusPx(1)).toBe(2)
    expect(systemStarRadiusPx(3)).toBe(3)
    expect(systemStarRadiusPx(12)).toBe(3)
    expect(systemStarRadiusPx(30)).toBe(4)
    expect(systemStarRadiusPx(150)).toBe(5)
    expect(systemStarRadiusPx(1e9)).toBe(6)
  })

  test('the disc radius never shrinks as mass grows', () => {
    let previous = 0
    for (let m = 0.5; m <= 1e6; m *= 1.07) {
      const r = systemStarRadiusPx(m)
      expect(r).toBeGreaterThanOrEqual(previous)
      previous = r
    }
  })
})

describe('system orbit dimming', () => {
  test('orbit rings sit well below the old full strength', () => {
    expect(SYSTEM_ORBIT_ALPHA).toBe(0.4)
    expect(SYSTEM_ORBIT_ALPHA).toBeLessThan(0.9)
    expect(SYSTEM_ORBIT_ALPHA).toBeGreaterThan(0)
  })
})

describe('galaxy borders in the system view', () => {
  test('borders fade with the zoom out, then are gone once the system view is nearly full', () => {
    expect(galaxyBorderFade(0)).toBe(1)
    expect(galaxyBorderFade(0.5)).toBeCloseTo(0.5, 9)
    expect(galaxyBorderFade(0.79)).toBeCloseTo(0.21, 9)
    expect(galaxyBorderFade(0.8)).toBe(0)
    expect(galaxyBorderFade(1)).toBe(0)
  })
})
