import { describe, expect, test } from 'bun:test'
import { awayNote, emptyTally, type AwayInput, type AwayTally } from '../src/save/away'
import type { SaveSummary } from '../src/save/format'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS

function simTimeForYears(years: number): number {
  return years / YEARS_PER_GAME_SECOND
}

function summaryAt(years: number, overrides: Partial<SaveSummary> = {}): SaveSummary {
  return { simTime: simTimeForYears(years), epochTime: simTimeForYears(years), stars: 1321, galaxies: 3, habitable: 0, yourStars: 4, heading: 'h', ...overrides }
}

function input(overrides: Partial<AwayInput> & { tally?: AwayTally }): AwayInput {
  return {
    nowMs: 0,
    savedAt: 0,
    summary: summaryAt(1.2e9),
    tally: emptyTally(0),
    stories: [],
    savedSpeed: 1,
    ...overrides,
  }
}

function story(text: string) {
  return { name: text, entry: { kind: 'adopted' as const, time: 1, text, x: 0, y: 0 } }
}

describe('away note', () => {
  test('a closed tab gives the waiting line', () => {
    const note = awayNote(input({ nowMs: 5 * MINUTE_MS, savedAt: 0 }))
    expect(note.heading).toBe('Welcome back · away 5 min')
    expect(note.lines[0]).toBe('Your universe is 1.2 billion years old · 1,321 stars · 3 galaxies · 4 of your stars shining')
    expect(note.lines).toContain('Time stood still while you were away.')
    expect(note.lines.some((line) => line.startsWith('While you were away'))).toBe(false)
  })

  test('a save that has no galaxies yet leaves the galaxy count out instead of saying 0', () => {
    const note = awayNote(input({ nowMs: 5 * MINUTE_MS, savedAt: 0, summary: summaryAt(1.2e9, { galaxies: 0 }) }))
    expect(note.lines[0]).toBe('Your universe is 1.2 billion years old · 1,321 stars · 4 of your stars shining')
  })

  test('a hidden tab gives counts and years', () => {
    const tally: AwayTally = { sinceSimTime: 0, starsBorn: 42, supernovae: 3, starsLost: 0, holeMerges: 0, novae: 0 }
    const note = awayNote(input({ nowMs: 2 * HOUR_MS, savedAt: 0, summary: summaryAt(1.2e9), tally: { ...tally, sinceSimTime: 0 } }))
    expect(note.lines).toContain('While you were away, 1.2 billion years passed · 42 stars ignited · 3 supernovae')
    expect(note.lines).not.toContain('Time stood still while you were away.')

    const span = awayNote(input({ summary: summaryAt(1.2e9), tally: { ...tally, sinceSimTime: simTimeForYears(1.02e9) } }))
    expect(span.lines).toContain('While you were away, 180 million years passed · 42 stars ignited · 3 supernovae')
  })

  test('adopted stories come first and are capped at two', () => {
    const tally: AwayTally = { sinceSimTime: simTimeForYears(1.02e9), starsBorn: 1, supernovae: 0, starsLost: 0, holeMerges: 0, novae: 0 }
    const note = awayNote(input({
      summary: summaryAt(1.2e9),
      tally,
      stories: [story('Lighthouse swelled into a red giant'), story('Orin was torn apart by the Heart of Veniarmo'), story('Vela went supernova')],
    }))
    const first = note.lines.indexOf('Lighthouse swelled into a red giant')
    const second = note.lines.indexOf('Orin was torn apart by the Heart of Veniarmo')
    const tallyLine = note.lines.findIndex((line) => line.startsWith('While you were away'))
    expect(first).toBeGreaterThan(0)
    expect(second).toBe(first + 1)
    expect(tallyLine).toBeGreaterThan(second)
    expect(note.lines).not.toContain('Vela went supernova')
  })

  test('under a minute the heading is only Welcome back', () => {
    expect(awayNote(input({ nowMs: 0 })).heading).toBe('Welcome back')
    expect(awayNote(input({ nowMs: 59_000 })).heading).toBe('Welcome back')
    expect(awayNote(input({ nowMs: MINUTE_MS })).heading).toBe('Welcome back · away 1 min')
  })

  test('the age line reads the same years as the HUD, from the epoch time', () => {
    const note = awayNote(input({ summary: summaryAt(1.8e9, { simTime: simTimeForYears(1.2e9) }) }))
    expect(note.lines[0].startsWith('Your universe is 1.8 billion years old')).toBe(true)
  })

  test('durations read as minutes, hours and days', () => {
    expect(awayNote(input({ nowMs: 45 * MINUTE_MS })).heading).toBe('Welcome back · away 45 min')
    expect(awayNote(input({ nowMs: 3 * HOUR_MS + 12 * MINUTE_MS })).heading).toBe('Welcome back · away 3 h 12 min')
    expect(awayNote(input({ nowMs: 2 * 24 * HOUR_MS + 5 * HOUR_MS })).heading).toBe('Welcome back · away 2 d 5 h')
  })
})
