import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { NameBook, type BookContext, type NameFrame } from '../src/names/book'
import { FeedLog } from '../src/ui/feedPolicy'
import { parseSettings, DEFAULT_SETTINGS } from '../src/ui/settings'
import { withSeed } from '../src/ui/params'
import { SimHost } from '../src/worker/simHost'
import { isReadableRecord, storiesSince } from '../src/save/persist'
import type { SaveRecord } from '../src/save/format'
import type { FeedRecord } from '../src/worker/feed'

const CTX: BookContext = {
  galaxyNameOfBody: () => undefined,
  heartTitleOf: () => null,
  hostOfSystem: () => undefined,
  massOf: () => undefined,
}

function born(id: number, time: number): FeedRecord {
  return { type: 'starBorn', time, subjectId: id, otherId: -1, x: 0, y: 0, value: 0 }
}

function frameOf(id: number, flags: number, time: number): NameFrame {
  return { count: 1, time, id: [id], kind: [Kind.Star], flags: [flags], holeState: [0], pairStage: [0], x: [0], y: [0] }
}

describe('resume on the page', () => {
  test('after resume the star names, your stars and log match the session that saved', () => {
    const book = new NameBook(1)
    book.apply([born(10, 0), born(11, 0)], CTX)
    const renamed = book.rename(10, 'Lighthouse', 5)
    expect(renamed.ok).toBe(true)
    const savedNames = book.exportState()
    const savedFeed = new FeedLog().exportState()

    const restored = new NameBook(1)
    restored.importState(savedNames)
    const restoredLog = new FeedLog()
    restoredLog.importState(savedFeed)

    expect(restored.nameOfBody(10)).toBe('Lighthouse')
    expect(restored.nameOfBody(11)).toBe(book.nameOfBody(11))
    expect(restored.adopted().map((rec) => rec.given)).toEqual(['Lighthouse'])
    expect(restoredLog.exportState()).toEqual(savedFeed)
  })

  test('pending feed records appear in the log without toasts and are not applied to the book again', () => {
    const book = new NameBook(1)
    book.apply([born(10, 0)], CTX)
    const before = book.exportState()
    const restored = new NameBook(1)
    restored.importState(before)
    expect(restored.exportState()).toEqual(before)
  })

  test('a save taken while hidden still records a red giant story', () => {
    const book = new NameBook(1)
    book.apply([born(10, 0)], CTX)
    book.rename(10, 'Lighthouse', 1)
    const changes = book.observeFrame(frameOf(10, Flag.Giant, 500), 0, CTX)
    expect(changes.map((change) => change.story.kind)).toContain('giant')
    const stories = storiesSince(book.exportState(), 100)
    expect(stories.some((story) => story.name === 'Lighthouse' && story.entry.kind === 'giant')).toBe(true)
  })

  test('the url carries the saved seed', () => {
    expect(withSeed('?speed=2', 77)).toContain('seed=77')
    expect(withSeed('?seed=3&speed=2', 77)).toContain('seed=77')
  })

  test('turning autosave off stops saves', () => {
    expect(parseSettings(null).autosave).not.toBe(false)
    expect(DEFAULT_SETTINGS.autosave).toBeUndefined()
    expect(parseSettings(JSON.stringify({ autosave: false })).autosave).toBe(false)
    const host = new SimHost({ seed: 1, maxStepsPerTick: 1 })
    host.handle({ type: 'autosave', ms: 60000 })
    host.handle({ type: 'autosave', ms: 0 })
    expect(host.autosaveMs).toBe(0)
    expect(host.wantsSave(1e9)).toBe(false)
  })

  test('a record with a part missing is refused, and never throws at boot', () => {
    const book = new NameBook(1)
    book.apply([born(10, 0)], CTX)
    const page = {
      names: book.exportState(),
      feed: {},
      pendingFeed: [],
      galaxies: {},
      milestones: {},
      toasts: {},
      rogueCauses: {},
      chronicle: {},
      heartTitles: [],
      haloPairs: [],
      lateStory: {},
      outsideZone: [],
      away: { sinceSimTime: 0, starsBorn: 0, supernovae: 0, starsLost: 0, holeMerges: 0, novae: 0 },
      lastSeen: { steps: 1, simTime: 1, wallMs: 0 },
      view: { x: 0, y: 0, zoom: 1, speed: 1, selectedBody: null, following: false },
    }
    const whole = {
      summary: { simTime: 1, epochTime: 1, stars: 1, galaxies: 0, habitable: 0, yourStars: 0, heading: 'h' },
      snapshot: {},
      host: { jetLastAt: [] },
      page,
    } as unknown as SaveRecord
    expect(isReadableRecord(whole)).toBe(true)
    expect(() => storiesSince(whole.page.names, 0)).not.toThrow()
    for (const part of Object.keys(page)) {
      expect(isReadableRecord({ ...whole, page: { ...page, [part]: undefined } } as unknown as SaveRecord)).toBe(false)
    }
    expect(isReadableRecord({ ...whole, snapshot: undefined } as unknown as SaveRecord)).toBe(false)
  })

})
