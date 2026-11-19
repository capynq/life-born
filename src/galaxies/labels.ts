import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import type { Galaxy } from './tracker'
import type { Anchor } from './membership'

export const GALAXY_LABEL_MAX = 12
export const LABEL_MIN_RADIUS_PX = 12
export const LABEL_EDGE_MARGIN_PX = 40
export const LABEL_FADE_CALLS = 24
export const LABEL_GAP_PX = 10
export const LABEL_CLAMP_PX = 14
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

export interface AvoidRect {
  x: number
  y: number
  w: number
  h: number
}

export const LABEL_BOX_PX = { w: 96, h: 18 }

export interface LabelAnchors {
  anchorOf(uid: number): Anchor | undefined
}

let shownCalls = new Map<number, number>()

export function clampY(y: number, view: LabelView): number {
  const pad = LABEL_CLAMP_PX * ART_SCALE
  return Math.min(Math.max(y, pad), view.viewH * ART_SCALE - pad)
}

function hitsAny(x: number, y: number, avoid: readonly AvoidRect[]): boolean {
  return avoid.some(
    (r) =>
      Math.abs(x - (r.x + r.w / 2)) < (r.w + LABEL_BOX_PX.w) / 2 && Math.abs(y - (r.y + r.h / 2)) < (r.h + LABEL_BOX_PX.h) / 2,
  )
}

export function layoutGalaxyLabels(
  galaxies: readonly Galaxy[],
  view: LabelView,
  out: GalaxyLabel[],
  anchors?: LabelAnchors,
  keepUid: number | null = null,
  avoid: readonly AvoidRect[] = [],
  far = false,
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
    if (!far && radiusPx < LABEL_MIN_RADIUS_PX && g.uid !== keepUid) {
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
    const gap = radiusPx + LABEL_GAP_PX * ART_SCALE
    const above = clampY(y - gap, view)
    const below = clampY(y + gap, view)
    const top = hitsAny(x, above, avoid) && !hitsAny(x, below, avoid) ? below : above
    out.push({ uid: g.uid, name: g.name, x, y: top, radiusPx, alpha: alpha * ramp })
  }
  shownCalls = next
  return out
}
