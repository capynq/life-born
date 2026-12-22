export const LEVELS = ['universe', 'galaxy', 'system', 'globe', 'surface'] as const

export type Level = (typeof LEVELS)[number]

/* Band values (far: near 1 at map zoom; system: near 1 at system view) at which each civ layer comes or goes. */
export const ROUTES_UNTIL_FAR = 0.6
/* Between these the trade lanes thin out, so none is left where they stop. */
export const LANES_LEAVE_FAR: readonly [number, number] = [0.3, ROUTES_UNTIL_FAR]
export const MARKS_UNTIL_FAR = 0.25
export const SHIPS_UNTIL_SYSTEM = 0.5
export const MARKS_UNTIL_SYSTEM = 0.5
export const SYSTEM_MARKS_FROM = 0.3
export const SYSTEM_LABELS_FROM = 0.5
export const FAR_VIEW_ABOVE = 0.5
/* In-system craft (LB-133 step 6) come in once the system view is half in, where its worlds are picked and named, and are full by SYSTEM_CRAFT_FULL. */
export const SYSTEM_CRAFT_FROM = 0.5
export const SYSTEM_CRAFT_FULL = 0.8

export const SYSTEM_MARKS_LIFT = 0.3
