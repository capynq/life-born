/* The Closer view's input (world-sim design 5.5, 5.6): one plain record per city, derived from the world model by fromWorld.ts, so the renderer never reads model state and a test can hand it any city. */

export const FAMILY = { riverstone: 0, sandcourt: 1, frostholm: 2, tidewright: 3, deepglow: 4 } as const
export const FAMILY_COUNT = 5
export const FAMILY_NAMES = ['Riverstone', 'Sandcourt', 'Frostholm', 'Tidewright', 'Deepglow'] as const

/* Ruin causes: the model's RUIN codes none to plague, impact (the design lists it; the model does not raise it), and the three a changed land brings (LB-132 slice A: drowned, iced, dried), which fromWorld maps from the model's codes. Each draws its own look (ruins.ts, ruinsLand.ts). */
export const CAUSE = { none: 0, faded: 1, war: 2, ended: 3, starved: 4, fall: 5, plague: 6, impact: 7, drowned: 8, iced: 9, dried: 10 } as const
export const CAUSE_COUNT = 11
export const CAUSE_NAMES = ['Living', 'Faded', 'War', 'They left', 'Famine', 'The Fall', 'Plague', 'Impact', 'Drowned', 'Iced', 'Dried'] as const

/* A blight running on a living town: its edge stands empty and its fields fail while it lasts. */
export const BLIGHT_NOW = { none: 0, plague: 1, famine: 2 } as const

/* The land around a city's site: a small patch of the world's cells centred on the site cell (PATCH_COLS x PATCH_ROWS, both odd), so the coast, the river and the hills of the view are the world's own, out to the edges of the widest and tallest common windows. */
export const PATCH_COLS = 15
export const PATCH_ROWS = 11

export interface CloserSite {
  /* A key for the ground: the world seed and the region, so a town resettled on a ruin stands on the same coast. */
  key: number
  /* Per patch cell, 0..1: open water, rough ground (highland and mountain), river, ice or snow, sand and dune, shallow shelf. */
  water: Float32Array
  rough: Float32Array
  river: Uint8Array
  cold: Float32Array
  sand: Float32Array
  shallow: Float32Array
  /* Per patch cell: the patch index the river flows on to, or -1. */
  down: Int16Array
}

export interface CloserCity {
  seed: number
  family: number
  /* Height factor from the world's gravity (design 5.1): 0.6 heavy, 1 normal, 1.4 light. */
  gravity: number
  /* Hue shift in degrees on roof and accent, keyed by the civ (design 5.1, up to 20 either way). */
  hue: number
  purpose: number
  origin: number
  capital: boolean
  size: number
  peak: number
  eraFounded: number
  eraNow: number
  /* The era a surviving town had reached before a Fall (it keeps those lots as ruins), or -1. */
  fallEra: number
  cause: number
  /* Years since the town died (0 while it lives). */
  ruinAge: number
  /* 0..1 war damage on a living town (its region's devastation). */
  damage: number
  blight: number
  /* The ruin a town was built over (design 4.5 builtOver): its era and peak, or null. */
  under: { era: number; peak: number } | null
  site: CloserSite
}

/* The core of the picture in city pixels: the town, its docks, pads and pits stand in it, and it is always on screen whole (frame.ts). EDGE_COLS and EDGE_ROWS keep a pier's tip and the stations over the town clear of the core's own edge, which in some windows is the edge of the screen and lies under the HUD's top bar. */
export const VIEW_W = 256
export const VIEW_H = 160
export const EDGE_COLS = 17
export const EDGE_ROWS = 13
