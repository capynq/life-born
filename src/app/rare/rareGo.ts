import type { SelectionControl } from '../selectionControl'
import type { CameraControl } from '../cameraControl'
import type { WorldLookup } from '../worldLookup'
import { entryOf, type RareBody } from './rareKinds'
import type { RareKind } from '../../ui/rareKinds.constants'

export interface RareGoDeps {
  selector: Pick<SelectionControl, 'selectStar' | 'selectPlanet'>
  cam: Pick<CameraControl, 'dive' | 'flyToSelection' | 'glideToPlanet' | 'back'>
  lookup: Pick<WorldLookup, 'slotOfStar'>
}

/* Selects a rare thing and flies there: to the world itself where the world is what is rare, to its whole system where its orbit is, else to the star with its worlds or to the body alone. */
export function goToRare({ selector, cam, lookup }: RareGoDeps, kind: RareKind, { id, planet, sun }: RareBody): void {
  const { goal } = entryOf(kind)
  const slot = planet === null || (goal !== 'world' && goal !== 'orbit') ? undefined : lookup.slotOfStar(id, planet)
  const world = slot?.state === 'present' ? slot.planet : undefined
  if (world === undefined) {
    selector.selectStar(id, sun ?? undefined)
  } else {
    selector.selectPlanet(id, world.index, world.name)
  }
  if (goal === 'lone') {
    cam.back.rememberOnce()
    cam.flyToSelection()
  } else if (goal === 'orbit') {
    cam.back.rememberOnce()
    cam.glideToPlanet()
  } else {
    cam.dive()
  }
}
