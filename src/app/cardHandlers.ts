import type { Camera } from '../render/camera'
import { stripMove } from '../render/selectionMove'
import { isPresent, systemOfStar } from '../systems'
import type { Action } from '../ui/actions'
import type { InfoCardHandlers } from '../ui/infoCard'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { HandWiring } from './handWiring'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { EndedStar } from './endedStar'
import type { Naming } from './naming'
import { systemZoomAt } from './pairFraming'
import { toSun, toWhole } from './pairMoves'
import type { SelectionControl } from './selectionControl'
import type { SettingsUi } from './settingsWiring'
import type { WorldLookup } from './worldLookup'

export interface CardWorld {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  naming: Pick<Naming, 'beginRename' | 'checkName' | 'rename'>
  selection: SelectionView
  selector: SelectionControl
  lookup: WorldLookup
  cam: CameraControl
  closeUp: CloseUp
  ended: () => Pick<EndedStar, 'followOffered'>
  settingsUi: Pick<SettingsUi, 'clouds' | 'setClouds'>
  dispatch: (action: Action) => void
  civs: { presence: { pick(civ: number, frame: FrameData | null): void }; toggleWatch(civ: number): void }
  hand: Pick<HandWiring, 'act'>
}

/* What the info card's buttons do. The world is read when a button is pressed, so the card can be built before the controllers it calls. */
export function createCardHandlers(world: () => CardWorld): InfoCardHandlers {
  return {
    onRenameStart: () => {
      world().naming.beginRename()
    },
    checkName: (text) => world().naming.checkName(text),
    onRename: (text) => world().naming.rename(text),
    onRelease: () => {
      world().naming.rename('')
    },
    onFollow: () => {
      world().dispatch('follow')
    },
    onBookmark: () => {
      world().dispatch('bookmark')
    },
    onFollowEnder: () => {
      world().ended().followOffered()
    },
    onClose: () => {
      world().selector.clear('card-close')
    },
    onSelectMoon: (index) => {
      const { client, selection, selector, lookup, closeUp } = world()
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null || selector.planet === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0) {
        return
      }
      const reading = lookup.slotAt(frame, at, selector.planet.index)
      if (!isPresent(reading) || reading.planet?.moons[index] === undefined) {
        return
      }
      if (closeUp.travelTo({ starId, planetIndex: selector.planet.index, moonIndex: index })) {
        return
      }
      selector.selectMoon(starId, selector.planet.index, index)
      closeUp.diveIn()
    },
    onBackToPlanet: () => {
      const { selection, selector } = world()
      if (selection.id === null || selector.planet === null) {
        return
      }
      selector.selectPlanet(selection.id, selector.planet.index, selector.planet.name)
    },
    onSelectPlanet: (index) => {
      const { seed, client, camera, selection, selector, lookup, cam, closeUp } = world()
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0) {
        return
      }
      const reading = lookup.slotAt(frame, at, index)
      const planet = reading.planet
      if (!isPresent(reading) || planet === undefined) {
        return
      }
      if (closeUp.travelTo({ starId, planetIndex: index, moonIndex: null })) {
        return
      }
      const move = closeUp.moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(seed, lookup.systemIdOfBody(starId)))
      selector.selectPlanet(starId, index, planet.name)
      if (stripMove(move, framing) === 'glide') {
        cam.glideToPlanet()
      }
    },
    onFrame: () => {
      world().closeUp.diveIn()
    },
    onToggleClouds: () => {
      const { settingsUi } = world()
      settingsUi.setClouds(!settingsUi.clouds)
    },
    onBack: () => {
      toWhole(world())
    },
    onSelectSun: (sun) => {
      const w = world()
      if (w.selection.id !== null) {
        toSun(w, sun, { zoom: w.camera.zoom, systemZoom: systemZoomAt(w.camera, w.lookup, w.selection.id) })
      }
    },
    onPickCiv: (civ) => {
      const { civs, client } = world()
      civs.presence.pick(civ, client.latest ?? null)
    },
    onWatchCiv: (civ) => {
      world().civs.toggleWatch(civ)
    },
    onHand: (action) => {
      world().hand.act(action)
    },
  }
}
