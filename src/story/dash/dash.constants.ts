import { ramp } from '../base/math'

export const METAL = ramp('#0c0e1a', '#171b2c', '#242b44', '#36405f', '#566088', '#8390b4')
export const RUST = ramp('#3a1c22', '#6a3030', '#a04c38', '#d07a48')
export const WELL = ramp('#070912', '#0c1020', '#121a2e')
export const FUEL = ramp('#7a2a34', '#c85a34', '#f09a48', '#ffd890', '#fff6d8')
export const SOUND = ramp('#2a5a6c', '#4a9aa4', '#90dcd4', '#e8fff4')
export const AMBER = ramp('#6a4420', '#c07a30', '#f4b04c', '#ffe6a4')
export const EMBER = ramp('#5a1c22', '#b0342c', '#f0603a', '#ffb080')
export const LEAF = ramp('#2c5a3a', '#4c9048', '#8cc858', '#d8f090')
export const DRY = ramp('#4a3828', '#7a5c38', '#a08048', '#c0a468')
export const SOIL = ramp('#241a24', '#3a2a2c')

/* The sill: a window's radius, the way from one to the next, half its width and its height. */
export const SILL = { r: 13, step: 35, wide: 88, high: 35, row: 18, hz: 30 }

/* Where the four windows stand from the middle of the sill. */
export const PLACES = { fuel: -55, hull: -20, air: 15, clock: 54 }

/* Heads of the screws, on the metal and on the mended plate. */
export const SCREWS = [[-68, 6], [-37, 4], [-3, 4], [-68, 29], [-37, 31], [-3, 31], [33, 5], [33, 30]] as const
export const RIVETS = [[40, 6], [68, 6], [40, 28], [68, 28]] as const

/* Between the windows: the plates of iron in her hold, one over the other, and what she keeps for later. */
export const STORES = { plates: { x: -38, y: 27, wide: 4, high: 2, each: 3, most: 6 }, heart: { x: 36, y: 12 }, kit: { x: 36, y: 24 } } as const

/* Where on the sill it is to be seen, from its middle and its upper edge. */
export const INTO = { fuel: { x: PLACES.fuel, y: SILL.row }, hull: { x: PLACES.hull, y: SILL.row }, air: { x: PLACES.air, y: SILL.row }, plates: { x: STORES.plates.x, y: SILL.row }, heart: STORES.heart, kit: STORES.kit } as const
export type Into = keyof typeof INTO
