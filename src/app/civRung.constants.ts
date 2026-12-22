/* The energy ladder's gates (world-sim design 11.1): a swarm or the home ring counts at a half; Type I wants the home world lit at least half (the civRows cover, the page's stand-in for the population at half its era's capacity, which the frame does not ship); II+ wants ten swarmed lights; towards III wants its swarmed lights at a quarter of its galaxy record's stars. */
export const SWARM_HALF = 0.5
export const RING_HALF = 0.5
/* From this share on a star's plates are seen on the map, and its people's pip is left off. */
export const PIP_OFF_FROM = 0.05
export const RUNG_I_COVER = 0.5
export const RUNG_II_PLUS_LIGHTS = 10
export const RUNG_III_SHARE = 0.25

export const RUNG = { zero: 0, one: 1, onePlus: 2, two: 3, twoPlus: 4, towardsThree: 5 } as const
export type Rung = (typeof RUNG)[keyof typeof RUNG]
