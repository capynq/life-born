import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import type { Galaxy } from './tracker'
import type { Anchor } from './membership'

export const GALAXY_LABEL_MAX = 12
export const LABEL_MIN_RADIUS_PX = 12
export const LABEL_EDGE_MARGIN_PX = 40
export const LABEL_FADE_CALLS = 24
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

export interface LabelAnchors {
  anchorOf(uid: number): Anchor | undefined
}

let shownCalls = new Map<number, number>()

export function layoutGalaxyLabels(
  galaxies: readonly Galaxy[],
  view: LabelView,
  out: GalaxyLabel[],
  anchors?: LabelAnchors,
  keepUid: number | null = null,
): GalaxyLabel[] {
  out.length = 0
  const fade = 1 - systemViewAlpha(view.zoom * ART_SCALE)
  if (fade < LABEL_MIN_ALPHA) {
    shownCalls = new Map()
    return out
  }
  const previous = shownCalls
  const next = new Map<number, number>()
  const ordered = [...galaxies].sort(
    (a, b) => (b.uid === keepUid ? 1 : 0) - (a.uid === keepUid ? 1 : 0) || b.count - a.count || a.uid - b.uid,
  )
  for (const g of ordered) {
    if (out.length >= GALAXY_LABEL_MAX) {
      break
    }
    if (g.established === false && g.uid !== keepUid) {
      continue
    }
    const anchor = anchors === undefined ? { x: g.cx, y: g.cy, presence: 1 } : anchors.anchorOf(g.uid)
    if (anchor === undefined) {
      continue
    }
    const alpha = fade * anchor.presence
    if (alpha < LABEL_MIN_ALPHA) {
      continue
    }
    const radiusPx = g.radius * view.zoom * ART_SCALE
    if (radiusPx < LABEL_MIN_RADIUS_PX && g.uid !== keepUid) {
      continue
    }
    const x = view.worldToScreenX(anchor.x) * ART_SCALE
    const y = view.worldToScreenY(anchor.y) * ART_SCALE
    const margin = LABEL_EDGE_MARGIN_PX
    if (x < -margin || y < -margin || x > view.viewW * ART_SCALE + margin || y > view.viewH * ART_SCALE + margin) {
      continue
    }
    const calls = Math.min(LABEL_FADE_CALLS, (previous.get(g.uid) ?? 0) + 1)
    next.set(g.uid, calls)
    const ramp = Math.min(1, calls / LABEL_FADE_CALLS)
    out.push({ uid: g.uid, name: g.name, x, y, radiusPx, alpha: alpha * ramp })
  }
  shownCalls = next
  return out
}
