/* How long a giant keeps the disc it was born with, in game seconds after the giant itself appears. Lightened: real discs round young giants last some 10 to 30 million years, 4 to 11 game seconds, too short to be met. A wide disc lasts longer, as its matter has farther to fall: DISC_LASTS_S up to the first of these widths from side to side, in AU, DISC_LASTS_WIDE_S from the second on. */
export const DISC_LASTS_S = 120
export const DISC_LASTS_WIDE_S = 360
export const DISC_WIDE_AU: readonly [number, number] = [2.4, 5]

/* The disc reaches this share of the giant's Hill radius, the denser its giant the further. A disc that turns with its planet is held out to 0.4 to 0.5 of it (Quillen & Trilling 1998; Ayliffe & Bate 2009), a dense one is cut nearer 0.3. */
export const DISC_HILL_SHARE: readonly [number, number] = [0.3, 0.4]
export const DISC_HEAVY_EARTHS: readonly [number, number] = [100, 1500]

export const EARTHS_PER_SUN = 332946

/* The shares of its life at which each of the four ages of a disc begins: whole, gaps cleared by its moons, dust running low. */
export const DISC_AGES: readonly [number, number, number] = [0, 0.2, 0.55]
