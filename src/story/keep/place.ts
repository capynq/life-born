import type { KeyValueStorage } from '../../save/db'
import { CHART_KEY, PLACE_KEY } from './keep.constants'
import type { StoryState } from './storyState'

interface Place {
  /* The universe it belongs to. */
  key: string
  at: number
  /* Without the stars she knows. */
  story: StoryState
}

interface Stars {
  key: string
  chart: StoryState['chart']
}

/* Her place, noted by the page at once: the last save may be some seconds older. */
export function notePlace(storage: KeyValueStorage, place: Place): void {
  storage.setItem(PLACE_KEY, JSON.stringify(place))
}

/* The stars she knows, written down each time they change and before her place: with a place there are always the stars of its time. */
export function noteStars(storage: KeyValueStorage, stars: Stars): void {
  storage.setItem(CHART_KEY, JSON.stringify(stars))
}

const starsOf = (storage: KeyValueStorage, key: string): StoryState['chart'] => {
  const stars = JSON.parse(storage.getItem(CHART_KEY) ?? 'null') as Stars | null
  return stars?.key === key ? stars.chart : undefined
}

/* The newer of the two, when both are of the same stay at the same star. */
export function lastPlace(storage: KeyValueStorage, key: string, savedAt: number, saved: StoryState | undefined): StoryState | undefined {
  try {
    const place = JSON.parse(storage.getItem(PLACE_KEY) ?? 'null') as Place | null
    const newer = place !== null && place.key === key && place.at > savedAt && saved !== undefined
    if (!newer || place.story.cradle.hostId !== saved.cradle.hostId || place.story.since !== saved.since) {
      return saved
    }
    const chart = starsOf(storage, key) ?? saved.chart
    return chart === undefined ? place.story : { ...place.story, chart }
  } catch {
    return saved
  }
}
