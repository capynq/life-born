/* The light of the city view (LB-149). It follows the globe's own star, and takes this many seconds to come round after it. */
export const SKY_EASE_S = 0.6
/* Past this many days a second the day no longer turns over the city: it stands in the light of a fair afternoon; the same for years and seasons. From the first number the turning fades out, at the second it is gone. */
export const DAYS_A_SECOND = [0.12, 0.3] as const
export const YEARS_A_SECOND = [0.08, 0.2] as const
export const FAIR = { side: 2.7, up: 0.58 } as const
/* The tilt of the axis that gives a full year of seasons, and the latitudes (radians) between which the seasons come in. */
export const FULL_TILT = 0.4
export const SEASONS_FROM = [0.12, 0.6] as const
/* Of an evening the lamps are lit from the height of the star at which the first go on to the one at which all are; late at night most go out again, to this share. */
export const ROOMS = { first: 0.1, all: -0.22, late: -0.45, deep: -0.8, left: 0.3 } as const
