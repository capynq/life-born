import { countsForBadge } from './feedDraft'
import type { FeedEntry, FeedSubject } from './feedTypes'

export type SavedPredicate = (entry: FeedEntry) => boolean
export type StoryKind = 'saved' | 'first' | 'rare'

export function isPlanetScale(entry: FeedEntry): boolean {
  return entry.loss === true || entry.subject.kind === 'rogue' || entry.subject.kind === 'planet' || entry.subject.kind === 'system'
}

export function isRareEvent(entry: FeedEntry): boolean {
  return entry.tier === 'critical' && !isPlanetScale(entry)
}

export function storyKeep(entry: FeedEntry, saved: SavedPredicate): boolean {
  return saved(entry) || entry.adopted !== undefined || entry.pinned === true || entry.story === true || isRareEvent(entry)
}

export function storyKindOf(entry: FeedEntry, saved: SavedPredicate): StoryKind {
  if (entry.pinned === true) {
    return 'first'
  }
  return saved(entry) || entry.adopted !== undefined ? 'saved' : 'rare'
}

export function storyNewest(entries: readonly FeedEntry[], saved: SavedPredicate): number {
  return entries.reduce((max, entry) => (storyKeep(entry, saved) && countsForBadge(entry) ? Math.max(max, entry.id) : max), 0)
}

export function storyOrder(entries: readonly FeedEntry[]): FeedEntry[] {
  return [...entries].sort((a, b) => a.time - b.time || a.id - b.id)
}

export function entrySaved(entry: FeedEntry, subjectSaved: (subject: FeedSubject) => boolean, bodySaved: (subject: FeedSubject) => boolean): boolean {
  const collapsed = entry.burst !== undefined && entry.count > 1
  return collapsed ? bodySaved(entry.subject) : subjectSaved(entry.subject)
}
