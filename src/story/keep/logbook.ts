import { reportFault } from '../../app/faults'
import type { SaveRecord, UniverseOptions } from '../../save/format'
import { SavePersistence, type PagePieces } from '../../save/persist'
import type { StartEnv } from '../../save/startup'
import type { SimClient } from '../../worker/client'
import { EXPLORE_PARTS } from './keep.constants'
import type { StoryState } from './storyState'

export interface Kept {
  story: StoryState
  /* Where the picture of her star stands: the menu's card for this universe looks there. */
  view: { x: number; y: number; zoom: number }
}

export interface Universe {
  seed: number
  options: UniverseOptions
  resumed: SaveRecord | null
}

export function piecesOf(kept: Kept | null): PagePieces {
  if (kept === null) {
    throw new Error('A Story between two stars has nothing to keep')
  }
  const { story, view } = kept
  return { ...EXPLORE_PARTS, view: { ...view, speed: 1, selectedBody: null, following: false }, story }
}

/* Story's saves go the same way as Explore's, into the same few places; a save of either is one kept universe. It always keeps itself, whatever Explore's own setting says. Between two stars `kept` has nothing, and nothing is saved. A save that fails is told as any fault of the page: Story has no toasts. */
export function logbookOf({ seed, options, resumed }: Universe, env: StartEnv, client: SimClient, kept: () => Kept | null): SavePersistence {
  let now: Kept | null = null
  const book = new SavePersistence({
    seed,
    options,
    mode: 'story',
    store: env.store,
    resumed,
    replaces: env.replaces,
    readAutosave: () => true,
    writeAutosave: () => undefined,
    setWorkerAutosave: (ms) => client.setAutosave(ms),
    requestSave: () => client.requestSave(),
    latest: () => client.latest,
    peekFeed: () => [],
    pieces: () => piecesOf(now),
    isHabitable: () => false,
    yourStars: () => 0,
    galaxyCount: () => 0,
    observeNames: () => undefined,
    notify: (text) => reportFault({ where: 'page', kind: 'save', message: text, stack: '' }),
    flashSaved: () => undefined,
  })
  client.onSave = (save) => {
    now = kept()
    if (now !== null) {
      book.onSave(save)
    }
  }
  return book
}
