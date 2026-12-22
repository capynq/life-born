import { describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { systemViewAlpha } from '../src/render/camera'
import { starLodAlpha } from '../src/render/sceneMath'
import { levelOf, RULES, zoomBands } from '../src/app/zoomLadder'
import { LEVELS } from '../src/app/zoomLadder.constants'

const SWEEP = Array.from({ length: 41 }, (_, k) => k / 40)
const BANDS = SWEEP.flatMap((far) => SWEEP.map((system) => ({ far, system })))

describe('the zoom ladder', () => {
  test('the bands are the two render fades, written out', () => {
    for (const farZoom of [0, 0.02, 0.05, 0.5]) {
      for (let k = -8; k <= 12; k++) {
        const zoom = 0.002 * 2 ** (k / 2)
        const b = zoomBands(zoom, farZoom)
        expect(b.far).toBe(1 - starLodAlpha(zoom, farZoom))
        expect(b.system).toBe(systemViewAlpha(zoom * ART_SCALE))
      }
    }
  })

  test('every rule says where its layer shows, written out', () => {
    for (const input of BANDS) {
      const { far, system } = input
      expect(RULES.ships.shown(input)).toBe(far < 0.6 && system < 0.5)
      expect(RULES.tradeFlow.shown(input)).toBe(RULES.ships.shown(input))
      expect(RULES.probes.shown(input)).toBe(far < 0.25 && system < 0.5)
      expect(RULES.crowns.alpha(input)).toBe(1 - system)
      expect(RULES.systemMarks.shown(input)).toBe(system >= 0.3)
      expect(RULES.systemMarks.alpha(input)).toBe(Math.min(1, (system - 0.3) / (1 - 0.3) + 0.3))
      expect(RULES.worldLabels.shown(input)).toBe(system >= 0.5)
      expect(RULES.farView.shown(input)).toBe(far > 0.5)
    }
  })

  test('trade thins out before the zooms where it stops, so no lane is cut off', () => {
    const alpha = (far: number, system: number): number => RULES.tradeFlow.alpha({ far, system })
    expect(alpha(0, 0)).toBe(1)
    expect(alpha(0.59, 0)).toBeLessThan(0.02)
    expect(alpha(0, 0.49)).toBeLessThan(0.02)
    for (let k = 1; k < SWEEP.length; k++) {
      expect(alpha(SWEEP[k], 0)).toBeLessThanOrEqual(alpha(SWEEP[k - 1], 0))
      expect(alpha(0, SWEEP[k])).toBeLessThanOrEqual(alpha(0, SWEEP[k - 1]))
    }
  })

  test('levels run from the universe to the globe; the surface only from a city’s depth', () => {
    expect(LEVELS).toEqual(['universe', 'galaxy', 'system', 'globe', 'surface'])
    expect(levelOf({ far: 1, system: 0 }, 0.01)).toBe('universe')
    expect(levelOf({ far: 0.3, system: 0 }, 0.1)).toBe('galaxy')
    expect(levelOf({ far: 0, system: 0.7 }, 10)).toBe('system')
    expect(levelOf({ far: 0, system: 1 }, 5000)).toBe('globe')
    for (const input of BANDS) {
      expect(levelOf(input, 1)).not.toBe('surface')
    }
  })
})
