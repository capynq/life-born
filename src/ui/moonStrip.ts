import { moonSpecAsPlanet } from '../render/closeFrame'
import { moonKind } from '../surface'
import type { PlanetSpec, PlanetState } from '../systems/types'
import { formatSignificant } from './describeFormat'
import { MOON_TYPE_LABEL } from './describePlanet'
import type { StripSystem } from './planetStrip'

const KEY_STRIDE = 64

/* The strip a moon's card shows: the moons of its parent planet, the selected one marked, so the card lists what the player is among, not the star's planets. A moon is drawn as a small barren globe (icy ones as frozen), at the parent's temperature; each slot's index is the moon's own. */
export function moonStripOf(starId: number, parentSeed: number, parent: PlanetSpec, parentState: PlanetState, current: number): StripSystem {
  const kinds = parent.moons.map((moon, k) => moonKind(moon, parentState.cls, parentSeed, k))
  return {
    key: -(starId * KEY_STRIDE + parent.index + 1),
    starSeed: parentSeed,
    planets: parent.moons.map((moon, k) => ({ ...moonSpecAsPlanet(moon), index: k })),
    states: kinds.map((kind) => ({ aAU: parentState.aAU, tempK: parentState.tempK, cls: kind === 'icy' ? 'frozen' : 'barren', inHabitableZone: false })),
    tips: parent.moons.map((moon, k) => `${moon.name} · ${MOON_TYPE_LABEL[kinds[k]].toLowerCase()} · radius ${formatSignificant(moon.radiusEarth)} Earth`),
    current,
    moons: true,
  }
}
