import { FRAMING_TOLERANCE, type Camera } from '../render/camera'
import type { CloseBody, TipBody } from '../render/closeup'
import { leadSunOf } from '../systems/pairStars'
import type { SelectionView } from '../ui/selection'
import type { FlightLink } from './closeUp'
import { hasOwnWorlds, systemZoomAt } from './pairFraming'
import { starBody, type SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface PairStepsDeps {
  camera: Camera
  lookup: WorldLookup
  selection: SelectionView
  selector: SelectionControl
  flight: FlightLink
  frame: (b: CloseBody) => void
}

/* The stops a pair adds to the way in and out (LB-137): galaxy, pair, star. */
export class PairSteps {
  private readonly d: PairStepsDeps

  constructor(deps: PairStepsDeps) {
    this.d = deps
  }

  /* The body a star's close-up is left for: the pair, for a star of one. */
  whole(starId: number): CloseBody {
    this.d.selector.choosePair()
    return starBody(starId)
  }

  /* Esc and Backspace from one star of a pair chosen in its system view: up to the pair. False when that is not where the view is. */
  out(): boolean {
    const { selector, camera, flight } = this.d
    if (!selector.sunChosen || selector.self || !camera.inSystemRange()) {
      return false
    }
    selector.choosePair()
    flight.flyToSelection()
    return true
  }

  /* Enter on a pair: its system view, from there the star that shines; on one of its stars: that star, or first its worlds when it has some. False where the system view is the stop to fly to. */
  into({ starId, sun }: TipBody): boolean {
    const { camera, lookup, selection, flight, frame } = this.d
    const pair = lookup.pairOf(starId)
    if (pair === null) {
      return false
    }
    const framed = selection.following && !flight.busy() && camera.zoom >= systemZoomAt(camera, lookup, starId, sun) * FRAMING_TOLERANCE
    if (framed || (sun !== undefined && !hasOwnWorlds(lookup, starId, sun))) {
      frame(starBody(starId, sun ?? leadSunOf(pair)))
      return true
    }
    return false
  }
}
