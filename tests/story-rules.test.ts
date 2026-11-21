import { describe, expect, test } from 'bun:test'
import { storyKeep, storyKindOf } from '../src/ui/storyRules'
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
