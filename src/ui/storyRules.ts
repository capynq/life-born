import type { FeedEntry } from './feedTypes'

export type SavedPredicate = (entry: FeedEntry) => boolean
export type StoryKind = 'saved' | 'first' | 'rare'

export function isPlanetScale(entry: FeedEntry): boolean {
  return entry.loss === true || entry.subject.kind === 'rogue' || entry.subject.kind === 'planet' || entry.subject.kind === 'system'
}

export function isRareEvent(entry: FeedEntry): boolean {
  return entry.tier === 'critical' && !isPlanetScale(entry)
}

export function storyKeep(entry: FeedEntry, saved: SavedPredicate): boolean {
  return saved(entry) || entry.adopted !== undefined || entry.pinned === true || isRareEvent(entry)
}

export function storyKindOf(entry: FeedEntry, saved: SavedPredicate): StoryKind {
  if (saved(entry) || entry.adopted !== undefined) {
    return 'saved'
  }
  return entry.pinned === true ? 'first' : 'rare'
}
