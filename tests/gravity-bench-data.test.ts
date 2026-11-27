import { describe, expect, test } from 'bun:test'
import { MISSING_BENCH_MESSAGE, benchResponseOk } from '../src/bench/gravityBench'

describe('gravity lab data check', () => {
  test('only a 200 json response counts as benchmark data', () => {
    expect(benchResponseOk(true, 'application/json')).toBe(true)
    expect(benchResponseOk(true, 'application/json; charset=utf-8')).toBe(true)
  })

  test('the Vite html fallback and a missing file both count as missing', () => {
    expect(benchResponseOk(true, 'text/html')).toBe(false)
    expect(benchResponseOk(true, null)).toBe(false)
    expect(benchResponseOk(false, 'application/json')).toBe(false)
  })

  test('the missing-data message names the folder and the command', () => {
    expect(MISSING_BENCH_MESSAGE).toBe('No benchmark data in out/bench. Run `bun scripts/snapshot.ts` to create it.')
  })
})
