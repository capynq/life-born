import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import { CLOSE_FADE_FROM } from '../render/closeup'
import { starLodAlpha } from '../render/sceneMath'
import { over } from '../render/glass/ease'
import { isSurface } from './citySurfaceRules'
import {
  FAR_VIEW_ABOVE,
  LANES_LEAVE_FAR,
  MARKS_UNTIL_FAR,
  MARKS_UNTIL_SYSTEM,
  ROUTES_UNTIL_FAR,
  SHIPS_UNTIL_SYSTEM,
  SYSTEM_LABELS_FROM,
  SYSTEM_MARKS_FROM,
  SYSTEM_MARKS_LIFT,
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

const full = (): number => 1

const routesShown = (b: Bands): boolean => b.far < ROUTES_UNTIL_FAR && b.system < SHIPS_UNTIL_SYSTEM

export const RULES = {
  tradeFlow: { shown: routesShown, alpha: (b) => (1 - over(LANES_LEAVE_FAR, b.far)) * (1 - over([0, SHIPS_UNTIL_SYSTEM], b.system)) },
  ships: { shown: routesShown, alpha: full },
  probes: { shown: (b) => b.far < MARKS_UNTIL_FAR && b.system < MARKS_UNTIL_SYSTEM, alpha: full },
  crowns: { shown: (b) => b.system < 1, alpha: (b) => 1 - b.system },
  systemMarks: { shown: (b) => b.system >= SYSTEM_MARKS_FROM, alpha: (b) => Math.min(1, (b.system - SYSTEM_MARKS_FROM) / (1 - SYSTEM_MARKS_FROM) + SYSTEM_MARKS_LIFT) },
  worldLabels: { shown: (b) => b.system >= SYSTEM_LABELS_FROM, alpha: full },
  civLabels: { shown: (b) => !isSurface(b.surface ?? 0), alpha: full },
  farView: { shown: (b) => b.far > FAR_VIEW_ABOVE, alpha: full },
  systemCraft: { shown: (b) => b.system >= SYSTEM_CRAFT_FROM, alpha: (b) => Math.min(1, (b.system - SYSTEM_CRAFT_FROM) / (SYSTEM_CRAFT_FULL - SYSTEM_CRAFT_FROM)) },
} satisfies Record<string, LayerRule>

export type RuleName = keyof typeof RULES
