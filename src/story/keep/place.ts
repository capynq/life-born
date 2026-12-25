import type { KeyValueStorage } from '../../save/db'
import { PLACE_KEY } from './keep.constants'
import type { StoryState } from './storyState'

interface Place {
  /* The universe it belongs to. */
  key: string
  at: number
  story: StoryState
}

/* Her place, noted by the page at once: the last save may be some seconds older. */
export function notePlace(storage: KeyValueStorage, place: Place): void {
  storage.setItem(PLACE_KEY, JSON.stringify(place))
}

/* The newer of the two, when both are of the same stay at the same star. */
export function lastPlace(storage: KeyValueStorage, key: string, savedAt: number, saved: StoryState | undefined): StoryState | undefined {
  try {
    const place = JSON.parse(storage.getItem(PLACE_KEY) ?? 'null') as Place | null
    const newer = place !== null && place.key === key && place.at > savedAt && saved !== undefined
    return newer && place.story.cradle.hostId === saved.cradle.hostId && place.story.since === saved.since ? place.story : saved
  } catch {
    return saved
  }
}
