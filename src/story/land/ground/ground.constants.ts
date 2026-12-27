import type { MatName } from '../../../render/closer/mats.constants'

/* The piece of land made for a landing, in cells of the picture, and where in it she comes down. */
export const FRAME = { w: 1360, h: 720, ox: 472, oy: 222 } as const
export const MIDDLE = { col: 680, row: 350 } as const

/* The land of the cities is this much wider under the boots: one cell of the world's map is CELL_PX of the picture. */
export const WIDER = 1.7
export const CELL_PX = 52 * WIDER
/* Over so many cells the end of the round passes over into its beginning. */
export const SEAM = 260
export const HIGHER = 1.2

/* A row of the picture is this share of a column on the ground. */
export const FORE = 0.75

/* How far from the shore the water is ankle deep and knee deep; further out one does not stand. */
export const WADE = { shallow: 9, knee: 19 } as const
export const WET = { land: 0, shallow: 1, knee: 2, deep: 3 } as const

/* Where the water changes its colour, by distance from the shore. */
export const SHELVES = { shallow: 5, near: 15, sea: 34 } as const

/* Stones and trees stand by the world, so many in a row once round it. */
export const STONES = { round: { cols: 290, rows: 218 }, from: 0.52, free: 34, small: 1.6, big: 7.5, wide: 5, wideFree: 60 } as const
export const TREES = { round: 1029, from: 0.3, free: 40, off: 5 } as const

/* The sun a landing is lit by never stands lower than this: at night she comes down at first light. */
export const SUN_UP = { least: 0.26, most: 0.72 } as const

/* The nearest shore is looked for this many cells of the map about the place pointed at. */
export const SHORE_REACH = 18

export type Inks = Partial<Record<MatName, string>>

/* How far bare rock and frost take the hue their globe shows. */
export const GLOBE_PULL = 0.75

/* Land with water and no life on it. */
export const BARE_INK: Inks = {
  grassA: '#c08a58', grassB: '#b17c4e', grassC: '#9f6e48', meadow: '#cc9a66', dry: '#c99a62', sand: '#dcb684', sandDark: '#c49a6a', wetSand: '#8f6c50', mud: '#7c5a44',
  rockA: '#b8917a', rockB: '#a07a68', rockC: '#7e5f56', deep: '#1c4a86', sea: '#235c98', river: '#3480b0', shallow: '#52a6bf',
}

/* Land that never had water. */
export const DRY_INK: Inks = {
  grassA: '#a4503a', grassB: '#924434', grassC: '#7a382f', meadow: '#b4603f', dry: '#b8683f', sand: '#cc8050', sandDark: '#9e553a', wetSand: '#7a3e30', mud: '#5e3028',
  rockA: '#94706c', rockB: '#745256', rockC: '#503a46',
}

/* A world without air: grey dust and stone. */
export const GREY_INK: Inks = {
  grassA: '#948c86', grassB: '#857d79', grassC: '#726b6a', meadow: '#a29a92', dry: '#9c938a', sand: '#b0a79c', sandDark: '#8a817b', wetSand: '#6d6664', mud: '#5b5557',
  rockA: '#a49c98', rockB: '#827b7c', rockC: '#5e585e',
}

export const FROST_INK: Inks = {
  grassA: '#b9c6d2', grassB: '#a6b6c6', grassC: '#92a4b8', meadow: '#cbd6de', dry: '#c2ccd4', sand: '#d4dce2', sandDark: '#aebccb', wetSand: '#93a9bd', mud: '#7f93a8',
  rockA: '#97a0ae', rockB: '#7b8596', rockC: '#5e6778', deep: '#1b3f78', sea: '#2a5f9a', river: '#4a8fc0', shallow: '#7fc0da',
}

/* Molten ground: the seas are fire. */
export const LAVA_INK: Inks = {
  grassA: '#4a3436', grassB: '#3e2b30', grassC: '#33242b', meadow: '#5a3c38', dry: '#64403a', sand: '#6e4438', sandDark: '#4f3230', wetSand: '#a8482c', mud: '#3a2628',
  rockA: '#5c484c', rockB: '#483840', rockC: '#322832', deep: '#ffc45e', sea: '#ff9a3c', river: '#f0702e', shallow: '#c8402f',
}

/* The first life: films and mats on wet stone and in the shallows, laid over the bare land. */
export const FILM_INK: Inks = {
  grassA: '#86a052', grassB: '#73924c', grassC: '#5f8246', meadow: '#9fb260', dry: '#a3a65a', sand: '#b4b468', sandDark: '#93a056', wetSand: '#64864a', mud: '#5a6f42',
  rockA: '#97a07a', rockB: '#7b8a66', rockC: '#5f6e54', deep: '#1f5a80', sea: '#277a8e', river: '#359a8c', shallow: '#5cb896',
}

/* How life takes the land: the last of it lies `reach` cells from the water and is taken by so much the later; patches of two sizes and how much the fine ones count, how much is sure and how much is chance. */
export const SOON = { reach: 260, late: 0.7, patch: 34, fine: 5, grain: 0.25, least: 0.15, more: 1.3 } as const

/* A world's own mats lie wherever life takes sooner than this, 0 to 255. */
export const MAT_LEAST = 232

/* A world with less open water than this share is a dry one. */
export const DRY_SHARE = 0.08

/* So much light falls into an open door. */
export const DOOR_LIGHT = 2
