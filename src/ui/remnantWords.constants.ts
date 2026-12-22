import type { HoleVersion, NeutronVersion } from '../render/remnantLook'

/* What the page says about a black hole or neutron star, by the version of it being drawn (LB-134). */
export const HOLE_WORDS: Record<HoleVersion, string> = {
  quiet: 'Quiet',
  sipping: 'Sipping gas',
  feeding: 'Feeding',
  jets: 'Firing jets',
  torn: 'Tearing a star apart',
}

export const HOLE_NOTES: Record<HoleVersion, string> = {
  quiet: 'Gravity so strong that light cannot leave',
  sipping: 'Taking in a little gas, which glows as it falls in',
  feeding: 'Gas swirls in around it in a hot, glowing disc',
  jets: 'Throwing jets of hot gas out along its spin axis',
  torn: 'It has torn a star apart and is pulling in its gas',
}

export const NEUTRON_WORDS: Record<NeutronVersion, string> = {
  newborn: 'Newborn neutron star',
  pulsar: 'Pulsar',
  spunUp: 'Spun-up pulsar',
  magnetar: 'Magnetar',
  quiet: 'Cooling neutron star',
}

export const NEUTRON_NOTES: Record<NeutronVersion, string> = {
  newborn: 'A new dead star, still wrapped in the glow of the blast that made it',
  pulsar: 'A spinning dead star sweeping a beam',
  spunUp: 'A dead star spun fast by the matter it swallowed',
  magnetar: 'A dead star with a huge magnetic field, looped in light',
  quiet: 'A dead star that has stopped shining its beam and is slowly cooling',
}

/* How long it has been what: the age counts from the star's death, so a kind it only became later is not named here. */
export const NEUTRON_STAGES: Record<NeutronVersion, string> = {
  newborn: 'newborn neutron star',
  pulsar: 'pulsar',
  spunUp: 'neutron star',
  magnetar: 'magnetar',
  quiet: 'neutron star',
}

/* The spin and feeding lines of the card; a hole with a figure to give is said as in selfCardLines. */
export const HOLE_FLOW = {
  quiet: 'Quiet · not feeding',
  sipping: 'Feeding a trickle',
  jets: 'Feeding · jets',
  torn: 'Feeding on a torn star',
  figure: 'Feeding',
}

export const SPIN_LINE = { lead: 'Spin', beaming: 'beaming', silent: 'no longer beaming' }

/* So that a word does not flicker at a threshold: a drawn strength gives a new word from `take` and keeps it down to `keep` (`first` for a body seen for the first time), and a hole's feeding has to pass a threshold by `slack` times to change its word. */
export const WORD_HOLD = { first: 0.5, take: 0.6, keep: 0.4, slack: 1.25 }
/* Bodies whose last word is remembered. */
export const WORDS_KEPT = 256
