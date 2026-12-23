import { civWord } from '../names/civNames'
import { plateLookOf } from '../render/swarmStars'
import { SWARM_ABANDONED, swarmCaptured, swarmHeldBy } from '../ui/swarmText'
import type { SwarmCardView } from '../ui/swarmRow'
import type { SwarmMark } from './civSwarms'

export type { SwarmCardView } from '../ui/swarmRow'

/* The star card's swarm row (W5, world-sim design 11.5): how much of the star's light is caught, with its plates in the holder's hue, and who holds it (a swarm stays when the star changes hands, so the holder need not have built it), or an abandoned swarm (a derelict holds no hue and no name). Null for a star with no swarm. */
export function swarmCardOf(seed: number, mark: SwarmMark | undefined, hueOf: (civ: number) => string, plate: { ink(civ: number): number; tone: number }): SwarmCardView | null {
  if (mark === undefined || !(mark.swarm > 0)) {
    return null
  }
  const share = Math.min(1, mark.swarm)
  const derelict = mark.civ < 0
  return {
    share,
    hue: derelict ? null : hueOf(mark.civ),
    plates: plateLookOf({ swarmHue: new Map([[mark.civ, derelict ? -1 : plate.ink(mark.civ)]]), swarmSpin: 0 }, mark.host, mark, plate.tone),
    title: swarmCaptured(Math.round(share * 100)),
    by: derelict ? SWARM_ABANDONED : swarmHeldBy(civWord(seed, mark.civ)),
  }
}
