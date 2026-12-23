import type { IconName } from './icons'

/* The rail's pictures and times (LB-135). */
export const RAIL_ICON: Readonly<Record<'colours' | 'fold' | 'ask' | 'stars', IconName>> = { colours: 'glass', fold: 'chevron', ask: 'help', stars: 'starCount' }

/* How long the plate stays after the pointer leaves its row, and how long another row waits while the pointer heads for the plate. */
export const PLATE_HOLD_MS = 320
export const PLATE_AIM_MS = 260
export const NEW_ROW_MS = 900
export const FLASH_MS = 1400

/* With room for fewer rows than this the list folds by itself. */
export const RAIL_MIN_ROWS = 2

/* The clear space round the plate at UI scale 1, in CSS px. */
export const PLATE_GAP_PX = 6

/* The windows a plate must not cover. */
export const PLATE_BLOCKS = '.card, .card-more, .controls, .settings, .codex, .codex-toggle'
