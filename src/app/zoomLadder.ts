import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import { CLOSE_FADE_FROM } from '../render/closeup'
import { starLodAlpha } from '../render/sceneMath'
import { isSurface } from './citySurfaceRules'
import {
  CROWN_SYSTEM_DIM,
  FAR_VIEW_ABOVE,
  FRONTS_UNTIL_SYSTEM,
  GROUND_WORLD,
  MARKS_UNTIL_FAR,
  MARKS_UNTIL_SYSTEM,
  MAX_REACH_PX,
  PIPS_UNTIL_FAR,
  PIPS_UNTIL_SYSTEM,
  ROUTES_UNTIL_FAR,
  SHIPS_UNTIL_SYSTEM,
  SHIP_SYSTEM_DIM,
  SYSTEM_FADE,
  SYSTEM_LABELS_FROM,
  SYSTEM_MARKS_FROM,
  SYSTEM_MARKS_LIFT,
  SWARM_HALOS_UNTIL_SYSTEM,
  SYSTEM_CRAFT_FROM,
  SYSTEM_CRAFT_FULL,
  type Level,
} from './zoomLadder.constants'

/* The one ladder of zoom levels (LB-133, docs/design/2026-12-11-traffic-and-zoom-levels.md section 4): the bands a zoom gives, and a named rule for each layer that asks them, so a layer is shown or dimmed by name and no module compares a band to a number of its own. Pure: no DOM, no state. The thresholds that render/ owns (systemViewAlpha, starLodAlpha, closeAlpha) stay there and are read from here. */

export interface Bands {
  /* Near 1 at map zoom, where stars fold into galaxy glows. */
  far: number
  /* Near 1 at system view. */
  system: number
  /* The surface level's depth past the globe's closest stop (CitySurface): 0 on the globe, 1 when a city fills the view. */
  surface?: number
}

export interface LayerRule {
  shown(b: Bands): boolean
  alpha(b: Bands): number
}

/* The bands at a camera zoom, given the zoom below which galaxies fold their stars (farZoomOf). */
export function zoomBands(zoom: number, farZoom: number): Bands {
  return { far: 1 - starLodAlpha(zoom, farZoom), system: systemViewAlpha(zoom * ART_SCALE) }
}

/* The level a zoom reads at: a city's depth past the globe reads as the surface. */
export function levelOf(b: Bands, zoom: number): Level {
  if (isSurface(b.surface ?? 0)) {
    return 'surface'
  }
  if (zoom >= CLOSE_FADE_FROM) {
    return 'globe'
  }
  if (b.system >= SYSTEM_LABELS_FROM) {
    return 'system'
  }
  return b.far < ROUTES_UNTIL_FAR ? 'galaxy' : 'universe'
}

const always = (): boolean => true
const full = (): number => 1

const routesShown = (b: Bands): boolean => b.far < ROUTES_UNTIL_FAR && b.system < SHIPS_UNTIL_SYSTEM

const regions: LayerRule = { shown: always, alpha: (b) => 1 - SYSTEM_FADE * b.system }

export const RULES = {
  regions,
  routes: { shown: routesShown, alpha: full },
  tradeFlow: { shown: routesShown, alpha: full },
  ships: { shown: (b) => b.far < ROUTES_UNTIL_FAR && b.system < SHIPS_UNTIL_SYSTEM, alpha: (b) => 1 - b.system * SHIP_SYSTEM_DIM },
  probes: { shown: (b) => b.far < MARKS_UNTIL_FAR && b.system < MARKS_UNTIL_SYSTEM, alpha: full },
  fronts: { shown: (b) => b.system < FRONTS_UNTIL_SYSTEM, alpha: full },
  pips: { shown: (b) => b.far < PIPS_UNTIL_FAR && b.system < PIPS_UNTIL_SYSTEM, alpha: (b) => regions.alpha(b) * (1 - b.system) },
  crowns: { shown: always, alpha: (b) => 1 - b.system * CROWN_SYSTEM_DIM },
  systemMarks: { shown: (b) => b.system >= SYSTEM_MARKS_FROM, alpha: (b) => Math.min(1, (b.system - SYSTEM_MARKS_FROM) / (1 - SYSTEM_MARKS_FROM) + SYSTEM_MARKS_LIFT) },
  worldLabels: { shown: (b) => b.system >= SYSTEM_LABELS_FROM, alpha: full },
  civLabels: { shown: (b) => !isSurface(b.surface ?? 0), alpha: full },
  farView: { shown: (b) => b.far > FAR_VIEW_ABOVE, alpha: full },
  systemCraft: { shown: (b) => b.system >= SYSTEM_CRAFT_FROM, alpha: (b) => Math.min(1, (b.system - SYSTEM_CRAFT_FROM) / (SYSTEM_CRAFT_FULL - SYSTEM_CRAFT_FROM)) },
  swarmHalos: { shown: (b) => b.system < SWARM_HALOS_UNTIL_SYSTEM, alpha: (b) => 1 - b.system / SWARM_HALOS_UNTIL_SYSTEM },
} satisfies Record<string, LayerRule>

export type RuleName = keyof typeof RULES

/* Whether the settled ground's world reach is held at its pixel cap at this zoom (galaxy zoom): the ground reads as one sheet. */
export function groundCapped(zoom: number): boolean {
  return GROUND_WORLD * zoom < MAX_REACH_PX
}
