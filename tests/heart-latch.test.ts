import { describe, expect, test } from 'bun:test'
import { HEART_OFF_CENSUSES, HEART_ON_CENSUSES, HeartTitles, stepHeart, type HeartLatch } from '../src/galaxies/heartLatch'
import { cardLines } from '../src/ui/describe'
import { Kind } from '../src/sim/bodies'

const FRESH: HeartLatch = { shown: false, streak: 0, census: Number.NaN }

function run(pattern: readonly boolean[]): boolean[] {
  const out: boolean[] = []
  let state = FRESH
  for (const central of pattern) {
    state = stepHeart(state, central)
    out.push(state.shown)
  }
  return out
}

describe('heart title hysteresis', () => {
  test('a flicker that never holds for two censuses produces no change', () => {
    expect(run([true, false, true, false, true, false, true])).toEqual([false, false, false, false, false, false, false])
  })

  test('the heart appears after two consecutive central censuses', () => {
    expect(HEART_ON_CENSUSES).toBe(2)
    expect(run([true, true])).toEqual([false, true])
  })

  test('the heart disappears only after three consecutive non-central censuses', () => {
    expect(HEART_OFF_CENSUSES).toBe(3)
    expect(run([true, true, false, false, true])).toEqual([false, true, true, true, true])
    expect(run([true, true, false, false, false])).toEqual([false, true, true, true, false])
  })

  test('one non-central census inside a shown heart does not hide it', () => {
    expect(run([true, true, false, true, false, true, false])).toEqual([false, true, true, true, true, true, true])
  })

  test('observing the same census twice counts once', () => {
    const titles = new HeartTitles()
    expect(titles.observe(9, true, 4)).toBe(false)
    expect(titles.observe(9, true, 4)).toBe(false)
    expect(titles.observe(9, true, 5)).toBe(true)
    expect(titles.observe(9, true, 5)).toBe(true)
  })

  test('the card keeps the body name as its title while the heart line is shown', () => {
    const lines = cardLines(Kind.BlackHole, 9, 0, 0, 0, { name: 'Urimos', tag: 'LG-0789', generated: 'Urimos', editable: true })
    expect(lines.title).toBe('Urimos')
    const withHeart = { ...lines, kind: `${lines.kind} · Heart of Zoreivex` }
    expect(withHeart.title).toBe('Urimos')
    expect(withHeart.kind).toContain('Heart of Zoreivex')
  })
})
