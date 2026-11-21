import { describe, expect, test } from 'bun:test'
import { PAUSED_FOCUS, focusLineOf } from '../src/ui/focusLine'
import { YEARS_PER_GAME_SECOND, formatYears } from '../src/ui/timeScale'

describe('focus line', () => {
  test('with nothing selected it shows the time scale at the effective speed', () => {
    expect(focusLineOf([{ label: 'Universe' }], 1, false)).toBe(`1 s = ${formatYears(YEARS_PER_GAME_SECOND)}`)
    expect(focusLineOf([], 8, false)).toBe(`1 s = ${formatYears(8 * YEARS_PER_GAME_SECOND)}`)
  })

  test('paused with nothing selected shows Paused', () => {
    expect(focusLineOf([], 0, true)).toBe(PAUSED_FOCUS)
    expect(focusLineOf([{ label: 'Universe' }], 0, false)).toBe(PAUSED_FOCUS)
  })

  test('with a selection it names the trail below the universe', () => {
    const crumbs = [{ label: 'Universe' }, { label: 'Velor' }, { label: 'Lumuven' }, { label: 'Planet b' }]
    expect(focusLineOf(crumbs, 4, false)).toBe('Velor · Lumuven · Planet b')
  })
})
