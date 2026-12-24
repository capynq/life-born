/* The first picture of a world is made for this long a frame. */
export const RARE_MAKE_MS = 0.6
/* The pictures of rare things (LB-144) in art pixels: on a tile, and on the bar and a toast; a world under its sun takes this share of the picture, its sun that. */
export const RARE_ART = 24
export const RARE_SMALL_ART = 26
export const RARE_LIT_SHARE = 0.8
export const RARE_SUN_SHARE = 0.54

/* A giant with two swarms on its orbit: the giant at the top and its sun below as shares of the picture, the middle and width of the orbit and its dots, the rocks, and how far they spread along it (radians) and across. */
export const TROJAN_PICTURE = { giant: 0.4, sun: 0.34, sunY: 0.72, reach: 0.5, dots: 40, rocks: 70, along: 0.45, across: 0.06 } as const

export const RARE_TEXT = {
  title: 'Rare',
  label: 'Rare things',
  back: 'The one before',
  next: 'The next one',
  unfold: 'Back to the list',
} as const
