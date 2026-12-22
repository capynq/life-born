import type { DeathShape } from './deathShape'
import type { CloudShellLook } from './shells'

/* How a dying star is drawn (LB-134 step 4, docs/design/2026-12-22-art-redesign/space/star-deaths.png). Times are seconds of the death's own clock, sizes world units or art pixels as named. */
export const DEATH_S = 7
export const MEMORY_RAMP_S = 1.5
export const MEMORY_TAU_S = 1.2
export const REMNANT_GAIN = 0.9
export const REMNANT_CLOUD: CloudShellLook = { rim: [0.8, 0.95, 1], interior: [0.55, 0.75, 1], filament: [1, 0.42, 0.28] }
export const PLANETARY_GAIN = 0.8
export const PLANETARY_CLOUD: CloudShellLook = { rim: [0.95, 0.42, 0.33], interior: [0.45, 0.9, 0.85], filament: null }
/* How far past its radius a cloud may still show, for leaving out the ones off screen. */
export const VIEW_MARGIN = 1.3

/* The explosion itself plays in wall time, whatever the sim clock does, so a star that dies as the player pauses or crawls never freezes as a white flash; from here on the shell ages only while the sim moves. */
export const DEATH_INTRO_S = 1.5

/* A blast's shell against today's remnant radius: a little under for a light star, over for the heaviest. */
export const SHELL_SIZE = { ia: 0.8, light: 0.8, heavySpan: 0.45, fromMass: 10, massSpan: 50 } as const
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

/* A shell thins as it outgrows the view (shares of the view's half diagonal), so it never lights the whole screen; from inside there is nothing left to see but its haze. */
export const VEIL: readonly [number, number] = [0.3, 1.1]
export const RADIUS_STEPS: readonly { below: number; step: number }[] = [{ below: 12, step: 0.25 }, { below: 24, step: 0.5 }]
export const MIN_SHELL_PX = 1.5
export const FULL_SHELL_PX = 3

export const FLASH_S = 1.35
export const FLASH_RISE_S = 0.12
export const FLASH_HOLD_S = 0.3
export const FLASH_GROW_S = 0.6
export const FLASH_SHRINK_FROM_S = 0.9
export const RAYS_S = 0.55
export const RAY_PX = 16
export const RAY_MIN_PX = 1
export const FLASH_BASE_PX = 4.6
export const FLASH_PER_ZOOM = 1.9
export const FLASH_FULL_PX = 7
export const FLASH_MASS_PX = 5
export const FLASH_MASS = 40
/* Closer in the ball follows its shell instead, up to a size that never fills the view. */
export const FLASH_SHELL_SHARE = 0.68
export const FLASH_CAP_PX = 30
export const GLOW_PX = 34
export const GLOW_MIN_PX = 12
export const GLOW_CAP_PX = 60
export const GLOW_STRENGTH = 1.6
/* Many deaths at once share the light: each one already burning takes this much off the next one's glow, and the fastest clocks take a share off all, so the screen never flashes. */
export const CROWD_SHARE = 0.5
export const FAST_FLASH = 0.55
/* The same for standing shells: past this many the next ones are dimmer. */
export const CROWD_SHELLS = 6
export const CROWD_SHELL_SHARE = 0.06

/* The paintings: a few per shape, each turned and mirrored by the star's own seed, so the set is small, made once and never grows. */
export const PAINTINGS_PER_SHAPE = 5
export const PAINTING_PX = 128
export const PAINTING_LEVELS = 4
export const FINE_PX = 256
export const FINE_FROM_PX = 60
export const FINE_CAP = 6
export const PAINTING_SPAN = 2.3
export const BAKE_BUDGET_MS = 0.7
export const WARM_BUDGET_MS = 0.3

export const DEATH_SHAPES: readonly DeathShape[] = ['neutron', 'hole', 'ia', 'ring', 'lobes', 'hourglass', 'eye']
export const NEBULA_SHAPES: readonly DeathShape[] = ['ring', 'lobes', 'hourglass', 'eye']

export const PAINTING_SALT = 0x6c61
export const NEBULA_SALT = 0x4e65
export const VARIANT_SALT = 0x7661
export const TURN_SALT = 0x7475
