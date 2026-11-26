import { describe, expect, test } from 'bun:test'
import { RecordIntake } from '../src/app/recordIntake'
import { SavedBook } from '../src/app/savedBodies'
import { FeedLog } from '../src/ui/feedLog'
import { pushRecords } from '../src/ui/recordPush'
import { planetLossMessage, say, type Message } from '../src/ui/messages'
import { observedToasts } from '../src/ui/toastPolicy'
import { keptToast } from '../src/ui/toastKeep'
import { Kind } from '../src/sim/bodies'
import type { FocusTarget, FeedWorld } from '../src/ui/feedTypes'
import type { FeedRecord } from '../src/worker/feed'

function world(): FeedWorld {
  return {
    now: () => 500,
    bodyAt: (id) => ({ x: 0, y: 0, kind: Kind.Star, sysId: id, mass: 1 }),
    hostStarOf: (sysId) => sysId,
    systemHabitable: () => false,
    galaxyAt: () => undefined,
    galaxyUid: () => undefined,
    designation: (id) => `S${id}`,
    planetName: (_id, index) => `P${index}`,
    haloName: () => undefined,
    galaxyNameOfBody: () => 'Velor',
  }
}

const stripped = (over: Partial<FeedRecord> = {}): FeedRecord => ({ type: 'planetStripped', time: 10, subjectId: 7, otherId: 42, x: 3, y: 4, value: 2, extra: { cause: 'ejected' }, ...over })

describe('LB-20: rogue, lost and dispersed planet events are not toasts unless the planet is saved', () => {
  test('the page-side rogue, lost and dispersed messages are not kept toasts', () => {
    expect(keptToast(say('planetRogue', 'LB-1 b'))).toBe(false)
    expect(keptToast(planetLossMessage('LB-1 b', 'engulfed'))).toBe(false)
    expect(keptToast(planetLossMessage('LB-1 b', undefined))).toBe(false)
    expect(keptToast(say('rogueSwallowed', 'star'))).toBe(false)
    expect(keptToast(say('galaxyDispersed', 'Velor'))).toBe(false)
  })

  test('pushed to the stack they are observed for the log and never shown', () => {
    const shown: string[][] = []
    const observed: Message[] = []
    const sink = observedToasts({ push: (lines) => void shown.push([...lines]) }, (m) => void observed.push(m), () => false, undefined)
    sink.push([say('planetRogue', 'LB-1 b')])
    sink.log([planetLossMessage('LB-1 b', 'engulfed')])
    expect(shown).toEqual([])
    expect(observed.map((m) => m.key)).toEqual(['planetRogue', 'planetSwallowed'])
  })

  test('a record for a planet that is not saved raises no toast, a saved one raises a toast that flies there', () => {
    const w = world()
    const pushed: Message[] = []
    const make = (book: SavedBook): RecordIntake =>
      new RecordIntake({
        feed: { pushRecords: (batch, saved) => pushRecords(new FeedLog(), w, batch, saved) },
        world: w,
        toasts: { push: (messages) => void pushed.push(...messages) },
        isBookmarked: (id) => book.bookmarked(id),
        isPlanetSaved: (sysId, planet) => book.planetSaved(sysId, planet),
        flushStories: () => undefined,
        now: () => 0,
      })
    make(new SavedBook(() => [])).intake([stripped(), stripped({ otherId: -1, extra: { cause: 'engulfed' } })])
    expect(pushed).toEqual([])
    const saved = new SavedBook(() => [])
    saved.toggle({ kind: 'planet', id: 7, planet: 2 })
    make(saved).intake([stripped()])
    expect(pushed.map((m) => m.key)).toEqual(['savedEvent'])
    const shown: { lines: string[]; click: (() => void) | undefined }[] = []
    const flown: FocusTarget[] = []
    const sink = observedToasts({ push: (lines, click) => void shown.push({ lines: [...lines], click }) }, () => undefined, () => false, (target) => void flown.push(target))
    sink.push(pushed)
    expect(shown).toHaveLength(1)
    shown[0].click?.()
    expect(flown.map((t) => t.subject)).toEqual([{ kind: 'rogue', id: 42, sysId: 7, planetIndex: 2 }])
  })
})
