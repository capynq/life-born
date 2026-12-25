/* What the card says of a pair as a whole, and of what passes between its stars (LB-137). */
export const PAIR_WORDS = {
  even: 'They keep an even distance as they circle',
  swing: (near: string, far: string) => `From ${near} to ${far} AU apart on every turn`,
  envelope: 'Both sink into one cloud of gas and spiral in',
  touching: 'So close that they share one skin and one heat',
  dead: 'A has died: a white dwarf is left of it',
  feeds: 'A, a white dwarf, feeds on B',
  feedsOnB: 'Gas from B falls on it',
  fedToA: 'Its gas falls on A',
  inCloud: (other: string) => `Sinks into one cloud of gas with ${other}`,
  apart: (text: string) => `${text} AU`,
  suns: (text: string) => `${text} Sun`,
} as const
