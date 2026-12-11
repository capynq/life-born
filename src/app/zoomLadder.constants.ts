export const LEVELS = ['universe', 'galaxy', 'system', 'globe', 'surface'] as const

export type Level = (typeof LEVELS)[number]

/* Band values (far: near 1 at map zoom; system: near 1 at system view) at which each civ layer comes or goes. */
export const ROUTES_UNTIL_FAR = 0.6
export const MARKS_UNTIL_FAR = 0.25
export const PIPS_UNTIL_FAR = 0.75
export const PIPS_UNTIL_SYSTEM = 1
export const FRONTS_UNTIL_SYSTEM = 0.5
export const SHIPS_UNTIL_SYSTEM = 0.5
export const MARKS_UNTIL_SYSTEM = 0.5
export const SYSTEM_MARKS_FROM = 0.3
export const SYSTEM_LABELS_FROM = 0.5
export const FAR_VIEW_ABOVE = 0.5
/* The swarmed stars' infrared halo (civilisations view, W5) is a map and galaxy picture: it fades out by the time the system view is half in, where the collector arcs take over. */
export const SWARM_HALOS_UNTIL_SYSTEM = 0.5
/* In-system craft (LB-133 step 6) come in once the system view is half in, where its worlds are picked and named, and are full by SYSTEM_CRAFT_FULL. */
export const SYSTEM_CRAFT_FROM = 0.5
export const SYSTEM_CRAFT_FULL = 0.8

/* How far the settled regions, the ships and the crowns dim as the system view takes over. */
export const SYSTEM_FADE = 0.6
export const SHIP_SYSTEM_DIM = 0.5
export const CROWN_SYSTEM_DIM = 0.6
export const SYSTEM_MARKS_LIFT = 0.3

/* The settled ground's kernel reach in world units: about half the civs' own settling reach (CIV.reach 40), so a galaxy's settled lights join into one ground at galaxy zoom. */
export const GROUND_WORLD = 22
export const MAX_REACH_PX = 22
