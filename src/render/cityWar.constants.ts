/* A city on a war's front in the surface view (LB-133): its smoke, its burnt quarter and the enemy's colour on the side the enemy holds. */

export const CITY_SMOKE = { light: [150, 148, 144], dark: [62, 60, 60], fire: [255, 150, 60], ember: [200, 70, 30] } as const
/* Smoke columns: at least SMOKE_MIN, one more per SMOKE_PER of devastation, at most SMOKE_MAX; each rises SMOKE_RISE pixels over SMOKE_PERIOD_S running seconds. */
export const SMOKE_MIN = 3
export const SMOKE_PER = 0.2
export const SMOKE_MAX = 6
export const SMOKE_RISE = 58
export const SMOKE_PERIOD_S = 3.2
export const SMOKE_PUFFS = 11
/* A young puff's cover (it thins as it rises). */
export const SMOKE_ALPHA = 0.95
/* The enemy's colour on its side of the view: a band this many pixels deep, at most this strong at the edge. */
export const ENEMY_BAND = 34
export const ENEMY_MIX = 0.5
/* The quarter toward the enemy darkens by up to this much at full devastation. */
export const QUARTER_DARK = 0.7
