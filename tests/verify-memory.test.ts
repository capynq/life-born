import { describe, expect, test } from 'bun:test'
import { batches, heldOver, LIGHT_GB, LONG_GB, PARENT_GB, PROCESS_GB, shareCount, unrecorded, weighs } from '../scripts/verify/limits'

describe('the memory of a run of verify', () => {
  test('as many processes run at once as cores and the booked GB allow, the long goldens counted as one', () => {
    expect([shareCount(16, 4, true), shareCount(16, 8, true), shareCount(16, 8, false), shareCount(8, 8, true), shareCount(8, 8, false), shareCount(1, 4, true)]).toEqual([3, 5, 6, 2, 2, 1])
    for (const gb of [8, 16]) expect(shareCount(gb, 99, true) * PROCESS_GB + LONG_GB + PARENT_GB).toBeLessThanOrEqual(gb)
  })

  test('no process is given more weight than its most, and every file goes into one', () => {
    const files = Array.from({ length: 80 }, (_, i) => `f${String(i).padStart(2, '0')}`)
    const weights = { f00: 4, f01: 1.3, f02: 1.3, f03: 1.3 }
    const lists = batches(files, { f00: 1, f01: 1, f79: 100 }, weights)
    expect(lists.flat().sort()).toEqual(files)
    for (const list of lists) expect(list.length === 1 || weighs(list, weights) <= PROCESS_GB).toBe(true)
    expect(lists.find((list) => list.includes('f00'))).toEqual(['f00'])
    expect(lists[0]).toContain('f79')
    expect(weighs(['unrecorded'], {})).toBe(LIGHT_GB)
    expect(batches([], {}, {})).toEqual([])
  })

  test('a run says which files were in a process that held more than planned', () => {
    expect(heldOver(['a', 'b'], PROCESS_GB, {})).toBeNull()
    expect(heldOver(['a', 'b'], 4.3, { a: 0.5 })).toBe(`OVER 4.3 GB held by one process, ${PROCESS_GB.toFixed(1)} planned: a b`)
    expect(heldOver(['heavy'], 3.5, { heavy: 4 })).toBeNull()
  })

  test('a run says which files have no record, without writing them all out', () => {
    expect(unrecorded(['a'], { a: 1 })).toBeNull()
    expect(unrecorded(['a', 'b'], { a: 1 })).toBe('NO RECORD for 1 of 2 test files (bun run verify -- --record): b')
    expect(unrecorded(['a', 'b', 'c', 'd', 'e', 'f', 'g'], {})).toBe('NO RECORD for 7 of 7 test files (bun run verify -- --record): a b c d e and 2 more')
  })
})
