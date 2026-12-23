import type { FrameData } from '../worker/protocol'
import { indexOfId } from '../ui/selection'
import { Flag, Kind } from '../sim/bodies'
import type { SelectionView } from '../ui/selection'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import type { EndedStar } from './endedStar'
import type { GalaxyWatch } from './galaxies'
import type { Naming } from './naming'
import { GALAXY_STANDS_MS } from './crumbPort.constants'
import { toWhole } from './pairMoves'
import type { CrumbPort } from './ports'
import { shownSun } from './shownSun'
import { sunName } from './sunName'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'
import type { RogueCauses } from '../ui/rogueCauses'
import { rogueTitleOf } from '../ui/describeStar'

export interface CrumbWorld {
  selection: SelectionView
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  naming: Pick<Naming, 'bodyTitle' | 'rogueTitle'>
  lookup: WorldLookup
  closeUp: CloseUp
  cam: CameraControl
  ended: Pick<EndedStar, 'hostOfEnded'>
  rogueCauses: Pick<RogueCauses, 'get'>
  latest: () => FrameData | null
}

/* What the breadcrumb path reads and the moves it can make. */
export function createCrumbPort(w: CrumbWorld): CrumbPort {
  const { selection, selector, galaxyWatch, naming, lookup, closeUp, cam, ended, rogueCauses, latest } = w
  const rogueTitle = (starId: number): string | null => {
    const frame = latest()
    const index = frame ? indexOfId(frame.id, frame.count, starId) : -1
    if (!frame || index < 0 || frame.kind[index] !== Kind.Planet || (frame.flags[index] & Flag.Rogue) === 0) {
      return null
    }
    const sysId = lookup.systemIdOfBody(starId)
    const title = rogueTitleOf(rogueCauses.get(sysId, frame.rogueIdx[index])?.origin ?? lookup.hostSpecOf(sysId, starId).designation, frame.rogueIdx[index])
    return naming.rogueTitle(sysId, frame.rogueIdx[index], title)
  }
  const bodyTitle = (starId: number): string => rogueTitle(starId) ?? naming.bodyTitle(starId)
  /* A body the choice passed to is in no galaxy until the page has looked again: the last one known stands in. */
  let seen: { starId: number; galaxy: { uid: number; name: string }; at: number } | null = null
  const galaxyOf = (starId: number): { uid: number; name: string } | null => {
    const galaxy = galaxyWatch.ofStar(starId) ?? ended.hostOfEnded(starId)
    if (galaxy !== undefined && galaxy !== null) {
      seen = { starId, galaxy: { uid: galaxy.uid, name: galaxy.name }, at: performance.now() }
      return galaxy
    }
    return seen !== null && selector.passedFrom(starId) === seen.starId && performance.now() - seen.at < GALAXY_STANDS_MS ? seen.galaxy : null
  }
  return {
    starId: () => selection.id,
    planet: () => selector.planet,
    galaxyUid: () => galaxyWatch.sel?.uid,
    galaxyNameOfSelection: () => (galaxyWatch.sel !== null && galaxyWatch.sel.name !== '' ? galaxyWatch.sel.name : null),
    galaxyOfStarUid: (starId) => galaxyOf(starId)?.uid,
    galaxyOfStarName: (starId) => galaxyOf(starId)?.name ?? null,
    bodyTitle,
    sunTitle: (starId) => {
      const sun = shownSun(selector, closeUp)
      return sun === null ? null : sunName(bodyTitle(starId), sun)
    },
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
    frame: (body) => {
      closeUp.frame(body)
    },
    toStar: () => {
      toWhole(w)
    },
    city: () => closeUp.city?.crumb() ?? null,
    leaveCity: () => closeUp.city?.leave() === true,
  }
}
