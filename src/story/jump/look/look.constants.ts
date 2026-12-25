/* How finely the way of the light about a place is reckoned. The steps run by the square of the way off, so that no cell needs a root. */
export const WAYS = 4096

/* How space bends. Light goes out in so many `shades`, dithered; `hump` brings what is drawn in, w² r, to one at its highest; a ripple is so `wide`, in cells, and past `spent` times that nothing is left of it. Where a cell would show itself, off by less than `still` cells, nothing is painted. */
export const LENS = { shades: 8, hump: 3.5, wide: 13, spent: 5, still: 0.33 } as const

/* Light comes in so many shades, and from `white` on it goes over into white, all of it `over` later. */
export const SHINE = { shades: 5, white: 0.6, over: 0.7 } as const

/* A bow of light: so many dots for each cell of it, fainter than `least` it is not painted, and its inner side is so much darker. */
export const BOW = { dots: 1.15, least: 0.04, inner: 0.75 } as const

/* The flash, in shares of its size: the light about it, first and how much it grows; its white heart; the arms along her way and across it, how long at first and by how much they grow, and how bright. */
export const FLASH_LIGHT = {
  fades: 1.6,
  glow: { from: 1.5, grows: 0.8, bright: 0.85, shades: 8 },
  heart: { wide: 0.6, shades: 6 },
  along: { from: 1.4, grows: 4.5, root: 2, bright: 1.5 },
  across: { from: 1.7, grows: -0.9, root: 1, bright: 1.3 },
} as const

/* What is left of her way: so many strands, the first the brightest; how far they part, in cells, and wave; each goes out from its far end, this much sooner or later. */
export const THREAD = { strands: 3, first: 1.25, others: 0.6, parts: 4, waves: 9, turns: 5, root: 6, ends: 0.75, embers: 1.2 } as const
