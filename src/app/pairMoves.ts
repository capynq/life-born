import { FRAMING_TOLERANCE } from '../render/camera'
import type { SunIndex } from '../systems/pairStars'
import type { SelectionView } from '../ui/selection'
import { backToStar } from './backToStar'
import type { CameraControl } from './cameraControl'
import type { CloseUp } from './closeUp'
import { starBody, type SelectionControl } from './selectionControl'

export interface PairMoves {
  selection: Pick<SelectionView, 'id'>
  selector: Pick<SelectionControl, 'self' | 'sunChosen' | 'planet' | 'choosePair' | 'selectStar' | 'followStar'>
  cam: Pick<CameraControl, 'job' | 'cancelMotion' | 'flyToSelection' | 'remember'>
  closeUp: Pick<CloseUp, 'stop' | 'leave' | 'travelTo'>
}

/* The card's star key and the breadcrumb's star step: from a star in its close-up out to its system, which for one of a pair is the pair; from a star of a pair chosen in the open system to the pair; else as from a world, back to its star. */
export function toWhole({ selection, selector, cam, closeUp }: PairMoves): void {
  if (selector.self && closeUp.stop() === 'close') {
    closeUp.leave()
  } else if (selector.sunChosen) {
    selector.choosePair()
    cam.remember()
    cam.flyToSelection()
  } else {
    backToStar(selection, selector, cam)
  }
}

/* The key of one star of a pair: as near to it as the view is, and at least where the two are seen apart. */
export function toSun({ selection, selector, cam, closeUp }: PairMoves, sun: SunIndex, view: { zoom: number; systemZoom: number }): void {
  if (selection.id === null || closeUp.travelTo(starBody(selection.id, sun))) {
    return
  }
  selector.selectStar(selection.id, sun)
  cam.remember()
  cam.flyToSelection(view.zoom < view.systemZoom * FRAMING_TOLERANCE ? undefined : view.zoom)
}
