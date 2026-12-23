/* How a pair's true ellipses are scaled to the page (pairOrbit.ts). The greatest eccentricity a planet is born with (generate.ts ECC_RARE), and the world units kept between the outermost path a planet can hold round A and B at its nearest: B's disc and a planet with its moons. */
export const PLANET_ECC_MOST = 0.4
export const PAIR_KEEP_OUT = 0.05
/* A pair whose separation is under this share of the one it was born with has been through a common envelope. */
export const SHRUNK_FROM = 0.99
/* The dead star of a pair is drawn as pale as one this long dead, game seconds, however old it is: a cooled one would pass for a red star. Its card gives its true age. */
export const PAIR_DWARF_COOLING_AGE = 100
/* Steps of a baked ellipse, even in the eccentric anomaly, so they are closest where the ellipse bends most. */
export const PAIR_PATH_SAMPLES = 256
