import { describe, expect, test } from 'bun:test'
import { SAVED_TOAST_GAP_MS, SavedToastGate } from '../src/ui/savedToasts'
import { storyKindOf, storyKeep } from '../src/ui/storyRules'
import { keptToast } from '../src/ui/toastKeep'
import { say } from '../src/ui/messages'
import type { FeedEntry } from '../src/ui/feedTypes'

function entry(over: Partial<FeedEntry>): FeedEntry {
  return { tier: 'routine', text: 'x', time: 0, subject: { kind: 'star', id: 9 }, source: 'sim', id: 1, count: 1, gone: false, ...over }
}

describe('saved-body toasts and story', () => {
  test('a bookmarked body speaks once per type inside the gap, then again', () => {
    const gate = new SavedToastGate()
    const record = { subjectId: 9, type: 'typeIa' as const }
    expect(gate.admit(record, 0)).toBe(true)
    expect(gate.admit(record, SAVED_TOAST_GAP_MS - 1)).toBe(false)
    expect(gate.admit({ subjectId: 9, type: 'nova' as const }, 1)).toBe(true)
    expect(gate.admit(record, SAVED_TOAST_GAP_MS)).toBe(true)
  })

  test('the saved-event message is a toast, and the story keeps saved-body events', () => {
    expect(keptToast(say('savedEvent', 'Medor · supernova'))).toBe(true)
    const saved = (e: FeedEntry): boolean => e.subject.id === 9
    expect(storyKeep(entry({}), saved)).toBe(true)
    expect(storyKindOf(entry({}), saved)).toBe('saved')
    expect(storyKindOf(entry({ pinned: true, subject: { kind: 'star', id: 3 } }), () => false)).toBe('first')
    expect(storyKindOf(entry({ tier: 'critical', subject: { kind: 'star', id: 3 } }), () => false)).toBe('rare')
  })
})
