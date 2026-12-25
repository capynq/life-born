/* How far from the middle the picture closes in, 1 its nearest edge: from the first ring at the most, each next one so much further out; and how grainy a ring's rim is. */
export const NARROW = { open: 1.62, shut: 0.8, rings: 3, apart: 0.2, grain: 0.16 } as const

/* His breath on her window: how far it goes to each side and up from the sill, how thick it is, and how uneven its rim. */
export const HAZE = { w: 132, h: 58, a: 0.3, rough: 0.34 } as const
export const HAZE_INK = [176, 200, 214] as const
