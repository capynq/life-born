import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import type { Galaxy } from './tracker'

export const GALAXY_LABEL_MAX = 12
export const LABEL_MIN_RADIUS_PX = 12
export const LABEL_EDGE_MARGIN_PX = 40
const LABEL_MIN_ALPHA = 0.02

export interface LabelView {
  zoom: number
  viewW: number
  viewH: number
  worldToScreenX(wx: number): number
  worldToScreenY(wy: number): number
}

export interface GalaxyLabel {
  uid: number
  name: string
  x: number
  y: number
  radiusPx: number
  alpha: number
}

export function layoutGalaxyLabels(
  galaxies: readonly Galaxy[],
  view: LabelView,
  out: GalaxyLabel[],
): GalaxyLabel[] {
  out.length = 0
  const alpha = 1 - systemViewAlpha(view.zoom * ART_SCALE)
  if (alpha < LABEL_MIN_ALPHA) {
    return out
  }
  const ordered = [...galaxies].sort((a, b) => b.count - a.count || a.uid - b.uid)
  for (const g of ordered) {
    if (out.length >= GALAXY_LABEL_MAX) {
      break
    }
    const radiusPx = g.radius * view.zoom * ART_SCALE
    if (radiusPx < LABEL_MIN_RADIUS_PX) {
      continue
    }
    const x = view.worldToScreenX(g.cx) * ART_SCALE
    const y = view.worldToScreenY(g.cy) * ART_SCALE
    const margin = LABEL_EDGE_MARGIN_PX
    if (x < -margin || y < -margin || x > view.viewW * ART_SCALE + margin || y > view.viewH * ART_SCALE + margin) {
      continue
    }
    out.push({ uid: g.uid, name: g.name, x, y, radiusPx, alpha })
  }
  return out
}
