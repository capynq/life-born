import type { Cue } from '../../hints/cue'
import type { Placing } from '../../hints/placing'
import type { LandScene } from '../../land/landScene'
import { FIRE } from '../hurt.constants'

/* What would make him whole here and now: what he bears, or one who lives by the fire he stands at. */
function here(land: LandScene, at: Placing): Cue | null {
  const { ashore: { care }, works: { hands } } = land
  const { item } = hands.held
  if (care.cures) {
    return { ...at.overHim('mend'), load: item?.kind }
  }
  const { nurse } = care
  return nurse === null || item !== null ? null : { ...at.byThing('mend', nurse.who, FIRE.over), way: 'tended' }
}

/* He is hurt: the hand's key where something helps. With a mark that does not go by itself he is led to the nearest fire where someone lives, else to her ladder. While the blow is fresh that is what he needs; later it is a step beside the road, and her ladder has its own. */
export function mend(land: LandScene, at: Placing, home: () => Cue | null): Cue | null {
  const { ashore: { care }, works: { bench: { needs: { hurts } }, hands } } = land
  if (!hurts.any) {
    return null
  }
  const need = hurts.fresh ? 'soon' : undefined
  const now = here(land, at)
  if (now !== null || !hurts.lasting || hands.held.item !== null) {
    return now && { ...now, need }
  }
  const { fire } = care
  const led = fire === null ? null : at.led({ ...at.byThing('mend', fire, FIRE.over), need, way: 'tended' }, fire, FIRE.near)
  return led ?? (hurts.fresh ? home() : null)
}
