/* The card's widths in CSS px at UI scale 1, and where it changes its arrangement: below `narrow` the gaps close and the meters lose their words, below `tight` the picture at the left goes too. */
export const CARD_WIDTH = { narrow: 800, tight: 720 } as const

/* The windows whose edges the card reads. */
export const CARD_NEIGHBOURS = ['.controls', '.civ-rail'] as const
