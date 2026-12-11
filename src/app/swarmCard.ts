import { civWord } from '../names/civNames'
import { SWARM_ABANDONED, swarmBuiltBy, swarmCaptured } from '../ui/swarmText'
import type { SwarmCardView } from '../ui/swarmRow'
import type { SwarmMark } from './civSwarms'

export type { SwarmCardView } from '../ui/swarmRow'

/* The star card's swarm row (W5, world-sim design 11.5): how much of the star's light is caught, with a ring of collectors filled to that share in the builder's hue, and who holds it, or an abandoned swarm (a derelict holds no hue and no name: the table no longer says who built it). Null for a star with no swarm. */
export function swarmCardOf(seed: number, mark: SwarmMark | undefined, hueOf: (civ: number) => string): SwarmCardView | null {
  if (mark === undefined || !(mark.swarm > 0)) {
    return null
  }
  const share = Math.min(1, mark.swarm)
  const derelict = mark.civ < 0
  return {
    share,
    hue: derelict ? null : hueOf(mark.civ),
    title: swarmCaptured(Math.round(share * 100)),
    by: derelict ? SWARM_ABANDONED : swarmBuiltBy(civWord(seed, mark.civ)),
  }
}
