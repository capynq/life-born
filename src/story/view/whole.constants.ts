/* The view of the whole system. `notch` is one turn of the wheel, on the way of 1 from her to all of it; `eager` how the view follows; a touch below `least` falls back to her once the wheel is still for `backS`. `from` on it is that view, and answers as it does. */
export const WHOLE = { notch: 0.17, eager: 9, least: 0.12, backS: 0.35, from: 0.12, home: 0.002 } as const

/* The picture leaves so many cells at its rim and as many as her sill takes below, and is never wider than `deep` of the system's own reach. */
export const FITS = { edge: 9, sill: 38, deep: 2.4 } as const

/* So small a picture would show worlds as grains: they grow by `worlds`, their moons' rounds by the power `rounds` of it, the sun until it is `sun` cells wide, from `from` of the way on. What is near one makes room for it, and less and less until `fades` of its own reach away. */
export const GROWS = { worlds: 2.3, rounds: 0.6, sun: 8.2, from: 0.3, fades: 2.6, by: 1.6 } as const

/* How long she is in it, in cells. */
export const HER = 11

/* The sign of a place she has seen: so clear of its world, and it answers a pointer this near. */
export const SIGN = { clear: 7, hit: 9 } as const
