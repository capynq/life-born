import { flees } from '../../danger/cues'
import type { Cue } from '../../hints/cue'
import type { Placing } from '../../hints/placing'
import { BOARDS } from '../../hands/hands.constants'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'

/* What the keys do for one a beast bears: it leaps, and he gets off. Where he has to go aboard it takes him to her ladder, and there he gets off first. */
export function astride(land: LandScene, at: Placing, home: () => Cue | null): (Cue | null)[] {
  const { dealings: { riding: { who } }, afoot: { pilot }, works: { hands } } = land
  if (who === null || who.aloft) {
    return []
  }
  const off = at.overHim('dismount')
  if (flees(land)) {
    const led = apart(pilot, hands.spots.stand('hatch')) > BOARDS ? home() : null
    return [led ?? { ...off, need: 'now' }]
  }
  return [at.overHim('bound'), off]
}
