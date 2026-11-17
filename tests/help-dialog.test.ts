import { describe, expect, test } from 'bun:test'
import { LEGEND, nextFocusIndex } from '../src/ui/help'

describe('legend swatches', () => {
  test('Distant sky is dim and dashed', () => {
    const sky = LEGEND.find((entry) => entry.name === 'Distant sky')
    expect(sky?.dim).toBe(true)
    expect(sky?.dashed).toBe(true)
  })

  test('only Distant sky is dashed', () => {
    expect(LEGEND.filter((entry) => entry.dashed).map((entry) => entry.name)).toEqual(['Distant sky'])
  })

  test('Lost world stays dim without a dashed swatch', () => {
    const lost = LEGEND.find((entry) => entry.name === 'Lost world')
    expect(lost?.dim).toBe(true)
    expect(lost?.dashed).toBeUndefined()
  })
})

describe('nextFocusIndex', () => {
  test('forward wraps from the last stop to the first', () => {
    expect(nextFocusIndex(2, 0, false)).toBe(1)
    expect(nextFocusIndex(2, 1, false)).toBe(0)
  })

  test('backward wraps from the first stop to the last', () => {
    expect(nextFocusIndex(2, 0, true)).toBe(1)
    expect(nextFocusIndex(2, 1, true)).toBe(0)
  })

  test('focus outside the dialog lands on the first stop, or the last when going backward', () => {
    expect(nextFocusIndex(3, -1, false)).toBe(0)
    expect(nextFocusIndex(3, -1, true)).toBe(2)
  })

  test('an empty dialog has nowhere to go', () => {
    expect(nextFocusIndex(0, -1, false)).toBe(-1)
  })
})
