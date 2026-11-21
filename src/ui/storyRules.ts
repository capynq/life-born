import type { FeedEntry } from './feedTypes'

export type SavedPredicate = (entry: FeedEntry) => boolean

export function storyKeep(entry: FeedEntry, saved: SavedPredicate): boolean {
  return entry.tier === 'critical' || entry.pinned === true || entry.adopted !== undefined || saved(entry)
}
