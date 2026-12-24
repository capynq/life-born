import type { DeathShape } from './deathShape'

/* How a dying star is drawn (LB-134 step 4, docs/design/2026-12-22-art-redesign/space/star-deaths.png). Times are seconds of the death's own clock, sizes world units or art pixels as named. */
export const DEATH_S = 7
export const MEMORY_RAMP_S = 1.5
export const MEMORY_TAU_S = 1.2
export const REMNANT_GAIN = 0.9
export const PLANETARY_GAIN = 0.8
/* How far past its radius a cloud may still show, for leaving out the ones off screen. */
export const VIEW_MARGIN = 1.3

/* The explosion itself plays in wall time, whatever the sim clock does, so a star that dies as the player pauses or crawls never freezes as a white flash; from here on the shell ages only while the sim moves. */
export const DEATH_INTRO_S = 1.5

/* A nebula's painting reaches past its wall to its frayed rays. */
export const NEBULA_SPAN = 1.12

export const SHELL_LIFT = 1.25
export const SHELL_IN: readonly [number, number] = [0.4, 0.95]
export const SHELL_HOLD_S = 2
export const SHELL_FADE_POWER = 0.6
export const SHELL_COOL: readonly [number, number] = [1.5, 5.5]
export const NEBULA_LIFT = 1.35
export const NEBULA_IN_S = 0.9
export const NEBULA_HOLD_S = 4
/* A shape whose painting was not ready when the star died comes in over this long. */
export const LATE_IN_S = 0.4

/* The lively shell's haze is a thin line close up, so it goes as the cloud grows on the screen. */
export const HAZE_GONE_PX: readonly [number, number] = [90, 200]

/* A shell thins as it outgrows the view (shares of the view's half diagonal), so it never lights the whole screen; from inside there is nothing left to see but its haze. */
export const VEIL: readonly [number, number] = [0.3, 1.1]
export const RADIUS_STEPS: readonly { below: number; step: number }[] = [{ below: 12, step: 0.25 }, { below: 24, step: 0.5 }]
export const MIN_SHELL_PX = 1.5
export const FULL_SHELL_PX = 3

export const FLASH_S = 1.35
export const FLASH_RISE_S = 0.2
/* A fire that will fill much of the view (its grown cloud's radius as a share of the view's half diagonal, from hardly to all) rises this much slower, or the whole view would flash. */
export const FLASH_WIDE: readonly [number, number] = [0.2, 0.7]
export const FLASH_WIDE_RISE_S = 0.9
export const FLASH_HOLD_S = 0.3
export const FLASH_SHRINK_FROM_S = 0.9
export const RAYS_S = 0.55
export const RAY_MIN_PX = 1
/* The fireball fills this much of the shell it drives, its rays reach this share of the grown cloud's size and its light that share: all of it is as large in space at every zoom. */
export const BALL_SHARE = 0.95
/* It starts at this share of that, as its light rises. */
export const BALL_FIRST = 0.2
export const RAY_SHARE = 0.85
export const GLOW_SHARE = 1.5
/* A light wider than this is laid sixteen pixels at a time. */
export const WIDE_LIGHT_PX = 32
/* What is left at the farthest zoom is a point of light. */
export const POINT_PX = 1.5
export const GLOW_STRENGTH = 1.6
/* On the map of a galaxy an explosion is a few pixels large, so while it is young its light alone, its rays and glow, has a least size and strength on the screen. It comes in where a cloud is no longer a point, goes where the explosion is large enough by itself (the grown cloud's radius in art pixels), and is out before the gas settles. */
export const BEACON = { raysPx: 20, glowPx: 26, glow: 1.6, holdS: 0.65, from: [1, 5], to: [26, 60] } as const
/* From inside, the fire and its light are thin, so an explosion that sweeps over the view never fills it with white. */
export const BALL_INSIDE = 0.27
/* Nor is it as hot there, in steps of its ramp. */
export const BALL_COOLS_INSIDE = 2.6
export const BALL_THINS: readonly [number, number] = [0.15, 0.7]
export const RAYS_GONE: readonly [number, number] = [0.9, 2.2]
export const GLOW_INSIDE = 0.12
/* A larger ball boils on a coarse net of this many cells across, drawn up smoothly, instead of pixel by pixel. */
export const BALL_NET = 56
export const BALL_NET_FROM_PX = 26
/* Many deaths at once share the light: each one already burning takes this much off the next one's glow, and the fastest clocks take a share off all, so the screen never flashes. */
export const CROWD_SHARE = 0.75
export const FAST_FLASH = 0.55
/* The same for standing shells: past this many the next ones are dimmer. */
export const CROWD_SHELLS = 6
export const CROWD_SHELL_SHARE = 0.06

/* The paintings of a shape, each its own picture (deathForms.constants.ts), turned, mirrored and coloured by the star's own seed. One is made when a star needs it, and at most this many are held: as many as clouds stand, 1.7 MB if every one is another. */
export const PAINTINGS_PER_SHAPE = 16
export const PAINTING_CAP = 40
/* So many more for stars that have just died while every place is taken by a cloud in view. */
export const YOUNG_ROOM = 8
/* What is made first: for the deaths of the last seconds, in view and not, for the clouds in view, for those that have left it, then the copies. */
export const RANK = { young: 0, youngAway: 1, seen: 2, away: 3, copy: 4 } as const
export const PAINTING_PX = 128
export const PAINTING_LEVELS = 4
export const FINE_PX = 256
export const FINE_FROM_PX = 60
/* One more than a galaxy keeps clouds, so on its map each has its own; 5 MB in all. */
export const FINE_CAP = 8
export const LARGE_CAP = 8
/* From this radius on a cloud is read off its large copy. */
export const LARGE_FROM_PX = 88
/* The copies are asked for from these radii on, to be ready by the time they show: the fine one takes some twenty frames. */
export const FINE_ASK_PX = 36
export const LARGE_ASK_PX = 62
export const PAINTING_SPAN = 2.3
export const BAKE_BUDGET_MS = 0.7

export const DEATH_SHAPES: readonly DeathShape[] = ['neutron', 'hole', 'ia', 'ring', 'lobes', 'hourglass', 'eye']
export const NEBULA_SHAPES: readonly DeathShape[] = ['ring', 'lobes', 'hourglass', 'eye']

export const PAINTING_SALT = 0x6c61
export const NEBULA_SALT = 0x4e65
export const VARIANT_SALT = 0x7661
export const TURN_SALT = 0x7475
