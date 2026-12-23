import { describe, expect, test } from 'bun:test'
import { concatList, gifAttempts, thinned } from '../scripts/shots/gif'
import { layoutSheet, sheetHtml, type SheetGroup } from '../scripts/shots/layout'
import { expand, parsePlan } from '../scripts/shots/plan'
import { anyPicture, exitCodeOf, failuresOf } from '../scripts/shots/report'
import { SHEET_MAX_PX, THUMB_WIDTH } from '../scripts/shots/shots.constants'
import type { Result } from '../scripts/shots/turn'

const group = (items: number, sides: number): SheetGroup => ({
  aspect: 0.625,
  items: Array.from({ length: items }, (_, i) => ({ label: `s ${i}`, pictures: Array.from({ length: sides }, () => 'a.png') })),
})

describe('shots: sheet layout', () => {
  test('one row a shot at full thumbnail size when it fits', () => {
    const sheet = layoutSheet([group(3, 1), group(2, 1)])
    expect(sheet.thumb).toBe(THUMB_WIDTH)
    expect(new Set(sheet.placed.map((p) => p.y)).size).toBe(2)
    expect(sheet.width).toBeGreaterThan(3 * THUMB_WIDTH)
  })

  test('before stands beside after in one cell', () => {
    const [placed] = layoutSheet([group(1, 2)]).placed
    expect(placed.width).toBe(2 * THUMB_WIDTH)
  })

  test.each([[group(60, 1)], [group(60, 2)], [group(200, 2)]])('many pictures stay under the limit both ways', (one) => {
    const sheet = layoutSheet([one, one])
    expect(sheet.width).toBeLessThanOrEqual(SHEET_MAX_PX)
    expect(sheet.height).toBeLessThanOrEqual(SHEET_MAX_PX)
    expect(sheet.placed).toHaveLength(2 * one.items.length)
    for (const a of sheet.placed) {
      expect(sheet.placed.some((b) => a !== b && a.x === b.x && a.y === b.y)).toBe(false)
    }
  })

  test('labels are escaped and a missing side says so', () => {
    const html = sheetHtml(layoutSheet([{ aspect: 1, items: [{ label: 'a <b>', pictures: [null, 'x.png'] }] }]), (file) => `file:///${file}`)
    expect(html).toContain('a &lt;b>')
    expect(html).toContain('<p>failed</p>')
    expect(html).toContain('file:///x.png')
  })
})

describe('shots: gif', () => {
  test('tries the widest first, never wider than the source, and thins the frames last', () => {
    const attempts = gifAttempts(600)
    expect(attempts[0]).toEqual({ width: 600, step: 1 })
    expect(Math.max(...attempts.map((a) => a.width))).toBe(600)
    expect(attempts[attempts.length - 1].step).toBeGreaterThan(1)
  })

  test('thinned frames keep the running time, and the list repeats the last one', () => {
    const film = { files: ['a', 'b', "c'd"], seconds: [0.1, 0.2, 0.3] }
    const half = thinned(film, 2)
    expect(half.files).toEqual(['a', "c'd"])
    expect(half.seconds[0]).toBeCloseTo(0.3)
    expect(concatList(film).split('\n').filter((l) => l.startsWith('file'))).toHaveLength(4)
    expect(concatList(film)).toContain("'c'\\''d'")
  })
})

describe('shots: failures and the exit code', () => {
  const cells = expand(parsePlan({ save: 'a', shots: [{ name: 'one', zoom: [1, 2] }, { name: 'film', film: { seconds: 1, fps: 3, zoom: { from: 1, to: 2 } } }] }, '/p'))
  const result = (cell: number, error: string | null): Result => ({ cell, ok: error === null, zoom: 1, files: [], seconds: [], error, notes: [] })
  const side = (name: string, errors: (string | null)[]) => ({ name, results: new Map(errors.map((error, i) => [i, result(i, error)])) })

  test('all taken: nothing listed, exit 0', () => {
    const failures = failuresOf(cells, [side('after', [null, null, null, null, null])])
    expect(failures).toEqual([])
    expect(exitCodeOf(failures)).toBe(0)
  })

  test('each failure is named with its reason, the frames of a film together, exit 1', () => {
    const failures = failuresOf(cells, [side('before', [null, 'no home', 'gone', 'gone', 'gone'])])
    expect(failures).toEqual(['one.2 (before): no home', 'film (before): gone [3 frames]'])
    expect(exitCodeOf(failures)).toBe(1)
  })

  test('a picture never taken is a failure, and only failures make no sheet', () => {
    expect(failuresOf(cells, [side('after', [null])])[0]).toBe('one.2 (after): not shot')
    expect(anyPicture([side('after', ['x', 'x'])])).toBe(false)
    expect(anyPicture([side('before', ['x']), side('after', [null])])).toBe(true)
  })
})
