import { describe, expect, test } from 'bun:test'
import { storyKeep } from '../src/ui/storyRules'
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
