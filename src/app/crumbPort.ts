import type { Selection } from '../ui/selection'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { GalaxyWatch } from './galaxies'
import type { Naming } from './naming'
import type { CrumbPort } from './ports'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface CrumbWorld {
  selection: Selection
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  naming: Naming
  lookup: WorldLookup
  closeUp: CloseUp
  cam: CameraControl
}

/* What the breadcrumb path reads and the moves it can make. */
export function createCrumbPort(w: CrumbWorld): CrumbPort {
  const { selection, selector, galaxyWatch, naming, lookup, closeUp, cam } = w
  return {
    starId: () => selection.id,
    planet: () => selector.planet,
    galaxyUid: () => galaxyWatch.sel?.uid,
    galaxyNameOfSelection: () => (galaxyWatch.sel !== null && galaxyWatch.sel.name !== '' ? galaxyWatch.sel.name : null),
    galaxyOfStarUid: (starId) => galaxyWatch.ofStar(starId)?.uid,
    galaxyOfStarName: (starId) => galaxyWatch.ofStar(starId)?.name ?? null,
    bodyTitle: (starId) => naming.bodyTitle(starId),
    moonName: (starId, planetIndex, moonIndex) => lookup.systemAround(starId).planets[planetIndex]?.moons[moonIndex]?.name ?? null,
    planetName: () => selector.planetName(),
    stop: () => closeUp.stop(),
    resetView: () => {
      cam.resetView()
    },
    selectGalaxy: (uid) => {
      selector.selectGalaxy(uid)
    },
    dive: () => {
      cam.dive()
    },
    selectStar: (id) => {
      selector.selectStar(id)
    },
    selectPlanet: (starId, planetIndex, name) => {
      selector.selectPlanet(starId, planetIndex, name)
    },
    closeInto: (body) => {
      closeUp.closeInto(body)
    },
    leaveTo: (to) => {
      closeUp.leaveTo(to)
    },
  }
}
