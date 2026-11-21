import { describe, expect, test } from 'bun:test'
import { entrySaved, storyKeep, storyKindOf, storyOrder } from '../src/ui/storyRules'
import { SavedBook } from '../src/app/savedBodies'
import type { FeedEntry } from '../src/ui/feedTypes'

function entry(over: Partial<FeedEntry>): FeedEntry {
  return { tier: 'routine', text: 'x', time: 0, subject: { kind: 'none', id: -1 }, source: 'sim', id: 1, count: 1, gone: false, ...over }
}

const none = (): boolean => false

describe('story rules', () => {
  test('keeps critical events, firsts and adopted-star events', () => {
    expect(storyKeep(entry({ tier: 'critical' }), none)).toBe(true)
    expect(storyKeep(entry({ pinned: true }), none)).toBe(true)
    expect(storyKeep(entry({ adopted: 3 }), none)).toBe(true)
  })

  test('keeps events on bookmarked bodies through the saved predicate', () => {
    expect(storyKeep(entry({ subject: { kind: 'star', id: 9 } }), (e) => e.subject.id === 9)).toBe(true)
    expect(storyKeep(entry({ subject: { kind: 'star', id: 9 } }), none)).toBe(false)
  })

  test('drops routine events that are neither first nor saved', () => {
    expect(storyKeep(entry({}), none)).toBe(false)
  })
})

describe('story rule for planet-scale losses', () => {
  const loss = (over: Partial<FeedEntry>): FeedEntry => entry({ tier: 'critical', loss: true, subject: { kind: 'system', id: 4, sysId: 4 }, ...over })

  test('a critical planet loss stays out of Story unless its star is saved', () => {
    expect(storyKeep(loss({}), none)).toBe(false)
    expect(storyKeep(loss({}), (e) => e.subject.id === 4)).toBe(true)
    expect(storyKeep(loss({ subject: { kind: 'rogue', id: 11 } }), none)).toBe(false)
  })

  test('a big critical event that is not planet-scale stays rare', () => {
    expect(storyKindOf(entry({ tier: 'critical', subject: { kind: 'galaxy', id: 2, uid: 2 } }), none)).toBe('rare')
    expect(storyKeep(entry({ tier: 'critical', subject: { kind: 'galaxy', id: 2, uid: 2 } }), none)).toBe(true)
    expect(storyKeep(entry({ tier: 'notable' }), none)).toBe(false)
  })
})

describe('collapsed burst rows and saved members', () => {
  const book = new SavedBook(() => [])
  book.toggle({ kind: 'star', id: 9 })
  const subjectSaved = (subject: FeedEntry['subject']): boolean => book.isSavedSubject(subject)
  const bodySaved = (subject: FeedEntry['subject']): boolean => book.isSavedBody(subject)
  const saved = (e: FeedEntry): boolean => entrySaved(e, subjectSaved, bodySaved)

  test('a burst of five with one saved member is not saved through that member', () => {
    const burst = entry({ burst: 'world', count: 5, tier: 'notable', subject: { kind: 'planet', id: 9, planetIndex: 2 } })
    expect(saved(burst)).toBe(false)
    expect(storyKeep(burst, saved)).toBe(false)
    expect(storyKindOf(burst, saved)).toBe('rare')
  })

  test('a burst keeps its saved icon when its own subject is the saved body', () => {
    const burst = entry({ burst: 'world', count: 5, tier: 'notable', subject: { kind: 'star', id: 9 } })
    expect(saved(burst)).toBe(true)
    expect(storyKindOf(burst, saved)).toBe('saved')
  })

  test('a single world still counts through its saved star', () => {
    const single = entry({ burst: 'world', count: 1, tier: 'notable', subject: { kind: 'planet', id: 9, planetIndex: 2 } })
    expect(saved(single)).toBe(true)
  })
})

describe('story order', () => {
  test('rows sort by the time they show, so a late announce does not reorder them', () => {
    const earlier = entry({ id: 1, time: 520, pinned: true })
    const announcedLater = entry({ id: 2, time: 460, pinned: true })
    expect(storyOrder([earlier, announcedLater]).map((e) => e.time)).toEqual([460, 520])
    expect(storyOrder([announcedLater, earlier]).map((e) => e.id)).toEqual([2, 1])
  })

  test('the newest shown time sits on top once the list is reversed', () => {
    const rows = storyOrder([entry({ id: 1, time: 520, pinned: true }), entry({ id: 2, time: 460, pinned: true })])
    expect([...rows].reverse().map((e) => e.time)).toEqual([520, 460])
  })
})
