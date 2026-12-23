export const PAIR_CARD_TEXT = {
  heat: (kelvin: string) => `Heat ${kelvin} K`,
  dead: (years: string) => `Stage white dwarf for about ${years}`,
  age: (years: string) => `Age ${years}`,
  together: (now: string, turn: string) => `${now} AU apart now · one turn takes ${turn}`,
  swing: (nearest: string, farthest: string) => `${nearest} to ${farthest} AU`,
} as const

/* Two stars whose distance changes by less than this share of it go round a circle to the eye, and are given no swing. */
export const SWING_LEAST = 0.05
/* Heat is given to this many kelvin. */
export const HEAT_STEP_K = 100
/* A swollen star's skin has cooled to about this, whatever its mass. */
export const GIANT_K = 3500
/* Astronomers' letters: the heavier star of a pair at birth is A, the other B. */
export const SUN_LETTERS = ['A', 'B'] as const
