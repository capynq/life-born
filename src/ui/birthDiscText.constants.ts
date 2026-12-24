/* The words of the disc a giant is born with (LB-144). */

/* Saturn's main rings from side to side, in AU: the tip's measure. */
export const SATURN_RINGS_AU = 0.00183

export const DISC_TEXT = {
  young: 'Young',
  label: 'Disc',
  /* By the age of the disc: whole, gaps, low. A giant without moons has no gaps to tell of. */
  story: ['Newborn, in a disc of dust', 'Moons clear gaps in its disc', 'Its disc runs out of dust'],
  noMoons: 'Still in its disc of dust',
  ages: ['A newborn giant in its disc of dust', 'Its new moons clear gaps in the disc', 'The dust runs low', 'The disc is gone'],
  ringLeft: 'The disc is gone and a small ring is left',
  /* With no star near. */
  lost: 'Thrown out young: only its own warmth lights the disc it was born in',
  dwarf: 'Young: its own warmth lights the disc it was born in',
} as const

/* What the rare list calls them. */
export const RARE_DISC = {
  giant: 'Giant in its birth disc',
  lost: 'Wanderer with a disc',
  dwarf: 'Brown dwarf with a disc',
} as const

export function discWide(au: string): string {
  return `${au} AU wide`
}

export function discTip(au: string, times: string): string {
  return `Its disc is ${au} AU from side to side, some ${times} times as wide as Saturn's rings. The Earth is 1 AU from the Sun`
}
