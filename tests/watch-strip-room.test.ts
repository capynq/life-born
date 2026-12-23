import { describe, expect, test } from 'bun:test'
import { STYLE_CSS } from './helpers/styleSheet'
import type { StarSample } from '../src/app/civTimeline'
import { areaOf, type AreaAxis } from '../src/app/watchStripArea'
import { markLimit, spreadMarks, thinEntries } from '../src/app/watchStripRoom'
import { MARK_ROOM } from '../src/app/watchStripRoom.constants'
import { STAGE } from '../src/systems/civ/config'
import { LATE_FLIP } from '../src/ui/calendar.constants'
import { areaColumns } from '../src/ui/watchArea'
import { areaTip } from '../src/ui/watchAreaText'

const css = STYLE_CSS
const track = { width: 400, scale: 1 }

describe('the pictograms keep inside the life line', () => {
  test('a crowded stage keeps its newest entry and its rare beats, in order', () => {
    const entries = Array.from({ length: 18 }, (_, k) => ({ k, rare: k % 6 === 0 }))
    const limit = markLimit(track, 0.5)
    expect(limit).toBe(7)
    const kept = thinEntries(entries, limit, (e) => e.rare)
    expect(kept.length).toBe(limit)
    expect(kept.filter((e) => e.rare).map((e) => e.k)).toEqual([0, 6, 12])
    expect(kept[kept.length - 1].k).toBe(17)
    expect(kept.map((e) => e.k)).toEqual([...kept.map((e) => e.k)].sort((a, b) => a - b))
    expect(thinEntries(entries, 2, (e) => e.rare).map((e) => e.k)).toEqual([12, 17])
    expect(thinEntries(entries, 30, () => true)).toEqual(entries)
  })

  test('a larger UI scale and a narrower track hold fewer', () => {
    expect(markLimit({ width: 400, scale: 1.5 }, 0.5)).toBe(5)
    expect(markLimit({ width: 60, scale: 1.5 }, 0.5)).toBe(MARK_ROOM.least)
  })

  test('as many as the limit lets through never touch, at every scale and width', () => {
    for (const scale of [1, 1.25, 1.5]) {
      for (const width of [420, 700, 940]) {
        const size = { width, scale }
        const count = markLimit(size, 1)
        for (const left of [0, 0.5, 1]) {
          const marks = Array.from({ length: count }, (_, key) => ({ key, left }))
          spreadMarks(marks, size)
          for (let k = 1; k < count; k++) {
            expect((marks[k].left - marks[k - 1].left) * width).toBeGreaterThanOrEqual(24 * scale)
          }
        }
      }
    }
  })

  test('marks that all fall at the end stand apart, each whole inside the track', () => {
    for (const size of [track, { width: 150, scale: 1.5 }]) {
      const marks = Array.from({ length: 12 }, (_, key) => ({ key, left: 1 }))
      spreadMarks(marks, size)
      const edge = (MARK_ROOM.edge * size.scale) / size.width
      expect(marks[0].left).toBeGreaterThanOrEqual(edge - 1e-9)
      expect(marks[11].left).toBeCloseTo(1 - edge, 9)
      for (let k = 1; k < marks.length; k++) {
        expect(marks[k].left).toBeGreaterThan(marks[k - 1].left)
      }
      expect(marks.map((m) => m.key)).toEqual(Array.from({ length: 12 }, (_, k) => k))
    }
  })
})

describe('the star count line of the stage they are in', () => {
  const axis: AreaAxis = { left: 0.5, right: 1, from: 1000, to: 2000, now: 1, anchors: null }
  const sample = (seq: number, year: number, stage: number, stars: number): StarSample => ({ seq, year, stage, stars })

  test('one count known after a load draws a line at once, marked as not heard before that', () => {
    const area = areaOf([sample(9, 1900, STAGE.starfaring, 128)], STAGE.starfaring, axis)!
    expect(area.xs[0]).toBe(0.5)
    expect(area.xs[area.xs.length - 1]).toBe(1)
    expect(new Set(area.ys).size).toBe(1)
    expect(area.heard).toBeCloseTo(0.95, 9)
    expect([area.low, area.top]).toEqual([128, 128])
  })

  test('the count they came into the stage with starts the line, heard whole', () => {
    const area = areaOf([sample(1, 400, STAGE.spacefaring, 1), sample(2, 1500, STAGE.starfaring, 5)], STAGE.starfaring, axis)!
    expect(area.xs[0]).toBe(0.5)
    expect(area.heard).toBe(0.5)
    expect([area.low, area.top]).toEqual([1, 5])
  })

  test('nothing for a people that has only ever held its one star, or with nothing heard', () => {
    expect(areaOf([sample(1, 1000, STAGE.settled, 1)], STAGE.settled, axis)).toBeNull()
    expect(areaOf([], STAGE.settled, axis)).toBeNull()
  })

  test('its first column is the one its stage block starts at', () => {
    for (const w of [200, 206, 311]) {
      for (const left of [0.125, 0.29, 0.5]) {
        const rows = areaColumns({ xs: [left, 1], ys: [0.5, 0.5], low: 1, top: 1 }, w)
        expect(rows.findIndex((y) => y >= 0)).toBe(Math.round(left * w))
        expect(rows[w - 1]).toBeGreaterThanOrEqual(0)
      }
    }
    expect(css).toMatch(/\.watch-seg \{[^}]*left: round\(calc\(var\(--from, 0\) \* 100%\), var\(--unit\)\);/)
  })

  test('the tip says when the counts begin at the opening of the universe', () => {
    expect(areaTip(3, 9, true)).toBe('Their stars this stage: 3 to 9')
    expect(areaTip(9, 9, false)).toBe('Their stars since you opened this universe: 9')
  })
})

describe('words that were cut', () => {
  test('the id on a card gives way before the name, and what is cut has its words in a tip', () => {
    expect(css).toMatch(/\.card \.title \.name-tag \{\s*flex: 0 1000 auto;/)
    expect(css).toMatch(/\.card \.name-text \{[^}]*text-overflow: ellipsis;/)
  })

  test('the late story words turn to the left of their line past the middle of the axis', () => {
    expect(LATE_FLIP).toBe(0.5)
    expect(css).toMatch(/\.calendar-late\.is-flipped \{[^}]*translate: round\(-100%, var\(--dp\)\) 0;/)
  })
})
