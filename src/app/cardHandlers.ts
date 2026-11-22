import type { Camera } from '../render/camera'
import { moonMove, stripMove } from '../render/selectionMove'
import { zoomToRevealMoons } from '../render/planets'
import { hostCut, hostForming, hostMask, hostsSystem, slotStatus, systemOfStar } from '../systems'
import type { Action } from '../ui/actions'
import type { InfoCardHandlers } from '../ui/infoCard'
import { indexOfId, type Selection } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { Naming } from './naming'
import type { SelectionControl } from './selectionControl'
import type { SettingsUi } from './settingsWiring'
import type { WorldLookup } from './worldLookup'

export interface CardWorld {
  seed: number
  client: Pick<SimClient, 'latest'>
  camera: Camera
  naming: Pick<Naming, 'beginRename' | 'checkName' | 'rename'>
  selection: Selection
  selector: SelectionControl
  lookup: WorldLookup
  cam: CameraControl
  closeUp: CloseUp
  settingsUi: Pick<SettingsUi, 'clouds' | 'setClouds'>
  dispatch: (action: Action) => void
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
    onClose: () => {
      world().selector.clear('card-close')
    },
    onSelectMoon: (index) => {
      const { seed, client, camera, selection, selector, lookup, cam, closeUp } = world()
      const frame = client.latest
      const starId = selection.id
      if (!frame || starId === null || selector.planet === null) {
        return
      }
      const at = indexOfId(frame.id, frame.count, starId)
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const host = lookup.hostAt(frame, at)
      const planet = host.planets[selector.planet.index]
      if (planet === undefined || planet.moons[index] === undefined) {
        return
      }
      if (closeUp.travelTo({ starId, planetIndex: selector.planet.index, moonIndex: index })) {
        return
      }
      const move = closeUp.moveTo(starId)
      const framing = camera.framesSystem(systemOfStar(seed, lookup.systemIdOfBody(starId)))
      const revealSpec = systemOfStar(seed, starId)
      const revealPlanet = selector.planet.index
      const revealZoom = zoomToRevealMoons(revealSpec, revealPlanet)
      selector.selectMoon(starId, revealPlanet, index)
      if (moonMove(move, framing, camera.zoom, revealZoom) === 'glide') {
        cam.glideToPlanet(revealZoom)
      }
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
      if (at < 0 || !hostsSystem(frame.kind[at], frame.sysId[at])) {
        return
      }
      const planet = lookup.hostAt(frame, at).planets[index]
      if (planet === undefined || slotStatus(planet, hostMask(frame, at), hostCut(frame, at), hostForming(frame, at)) !== null) {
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
    onCloseButton: () => {
      world().closeUp.closeButtonPress()
    },
    onToggleClouds: () => {
      const { settingsUi } = world()
      settingsUi.setClouds(!settingsUi.clouds)
    },
    onBack: () => {
      const { selection, selector, cam } = world()
      if (selection.id !== null) {
        if (cam.job !== null) {
          cam.cancelMotion()
        }
        selector.selectStar(selection.id)
        if (!selection.following) {
          selection.toggleFollow()
        }
      }
    },
  }
}
