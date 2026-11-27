import type { GalaxyTracker } from '../galaxies/tracker'
import type { NameBook } from '../names/book'
import type { Camera } from '../render/camera'
import type { HabitabilityCache } from '../render/planetOverlay'
import { SavePersistence } from '../save/persist'
import type { SaveStore } from '../save/db'
import type { SaveRecord, UniverseOptions } from '../save/format'
import { savedPlanetOf } from './planetResume'
import type { SelectionControl } from './selectionControl'
import type { Hud } from '../ui/hud'
import type { Milestones } from '../ui/milestones'
import type { SelectionView } from '../ui/selection'
import { loadSettings, updateSettings } from '../ui/settings'
import type { SpeedControl } from '../ui/speed'
import type { KeyValueStorage } from '../ui/onboarding'
import type { SimClient } from '../worker/client'
import type { FeedWiring } from './feedWiring'
import type { GalaxyWatch } from './galaxies'
import type { Naming } from './naming'
import type { RogueCauses } from '../ui/rogueCauses'
import type { LateStory } from './lateStory'
import type { SavedBook } from './savedBodies'
import type { SavedWorlds } from './savedWorlds'
import type { HandWiring } from './handWiring'

export interface PersistWorld {
  selector: Pick<SelectionControl, 'planet' | 'self'>
  lateStory: LateStory
  savedBook: SavedBook
  savedWorlds: SavedWorlds
  hand: Pick<HandWiring, 'exportState'>
  client: SimClient
  names: NameBook
  naming: Naming
  feed: FeedWiring['feed']
  toasts: FeedWiring['toasts']
  toastPolicy: FeedWiring['policy']
  galaxies: GalaxyTracker
  galaxyWatch: GalaxyWatch
  milestones: Milestones
  rogueCauses: RogueCauses
  camera: Camera
  speed: SpeedControl
  selection: SelectionView
  habitability: HabitabilityCache
  hud: Hud
  now: () => number
  restingSpeed: () => number
}

export interface PersistArgs {
  seed: number
  options: UniverseOptions
  store: SaveStore | null
  resumed: SaveRecord | null
  storage: KeyValueStorage
}

function planetPart(planet: { index: number; moon: number | null } | undefined): { planet?: { index: number; moon: number | null } } {
  return planet === undefined ? {} : { planet }
}

/* The save writer, fed from the page parts it saves. The parts are read when a save is made, so it can be built before they exist. */
export function createPersistence(args: PersistArgs, parts: () => PersistWorld): SavePersistence {
  const { seed, options, store, resumed, storage } = args
  return new SavePersistence({
    seed,
    options,
    store,
    resumed,
    readAutosave: () => loadSettings(storage).autosave !== false,
    writeAutosave: (on) => updateSettings(storage, { autosave: on }),
    setWorkerAutosave: (ms) => parts().client.setAutosave(ms),
    requestSave: () => parts().client.requestSave(),
    latest: () => parts().client.latest,
    peekFeed: () => parts().client.peekFeed(),
    pieces: () => {
      const { names, feed, galaxies, galaxyWatch, milestones, toastPolicy, rogueCauses, camera, selection, selector, lateStory, savedBook, savedWorlds, hand } = parts()
      const saved = savedBook.exportState()
      const earned = hand.exportState()
      return {
        names: names.exportState(),
        feed: feed.log.exportState(),
        galaxies: galaxies.exportState(),
        chronicle: galaxyWatch.chronicleState(),
        milestones: milestones.exportState(),
        toasts: toastPolicy.exportState(),
        rogueCauses: rogueCauses.exportState(),
        heartTitles: galaxyWatch.heartTitlesState(),
        haloPairs: galaxyWatch.haloPairsState(),
        lateStory: lateStory.exportState(),
        outsideZone: savedWorlds.exportState(),
        ...(saved.length > 0 ? { saved } : {}),
        ...(earned === undefined ? {} : { hand: earned }),
        view: { x: camera.x, y: camera.y, zoom: camera.zoom, speed: parts().restingSpeed(), selectedBody: selection.id, following: selection.following, ...planetPart(savedPlanetOf(selector, selection.id)), ...(selector.self ? { self: true as const } : {}) },
      }
    },
    isHabitable: (id) => (parts().habitability.get(id)?.habitable ?? 0) > 0,
    yourStars: () => parts().names.adopted().filter((rec) => rec.ended === undefined).length,
    galaxyCount: () => parts().galaxies.list.filter((g) => g.established !== false).length,
    observeNames: (frame) => {
      const { naming, now } = parts()
      naming.observeFrame(frame, now())
    },
    notify: (text) => parts().toasts.hint(text),
    flashSaved: () => parts().hud.flashSaved(),
  })
}
