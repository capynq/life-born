import { ART_SCALE } from '../config'
import { systemViewAlpha } from '../render/camera'
import type { Galaxy } from './tracker'
import type { Anchor } from './membership'

export const GALAXY_LABEL_MAX = 12
export const LABEL_MIN_RADIUS_PX = 4
export const LABEL_EDGE_MARGIN_PX = 40
export const LABEL_FADE_CALLS = 24
export const LABEL_GRACE_CALLS = 6
export const LABEL_GAP_PX = 10
/* A label sits this far from the core at most, as a share of the shorter view side: just above the tour's bracket, not out by a far star of a wide galaxy. */
export const LABEL_REACH_MAX = 0.3
export const LABEL_CLAMP_PX = 14
export const FORMING_LABEL = 'forming'
export const FORMING_LABEL_MAX = 6
const LABEL_MIN_ALPHA = 0.02
const SLOT_ABOVE = 0
const SLOT_BELOW = 1
const SLOT_RIGHT = 2
const SLOT_COUNT = 4

export interface LabelView {
  zoom: number
  viewW: number
  viewH: number
  /* The height above a card; labels stay inside it. */
  readonly freeH?: number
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
  forming: boolean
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

interface Spot {
  x: number
  y: number
}

interface Shown {
  calls: number
  missed: number
}

let shownCalls = new Map<number, Shown>()
let shownSlots = new Map<number, number>()

export function clampY(y: number, view: LabelView): number {
  const pad = LABEL_CLAMP_PX * ART_SCALE
  return Math.min(Math.max(y, pad), (view.freeH ?? view.viewH) * ART_SCALE - pad)
}

function clampX(x: number, view: LabelView): number {
  const pad = LABEL_CLAMP_PX * ART_SCALE
  return Math.min(Math.max(x, pad), view.viewW * ART_SCALE - pad)
}

function overlaps(a: Spot, b: Spot): boolean {
  return Math.abs(a.x - b.x) < LABEL_BOX_PX.w && Math.abs(a.y - b.y) < LABEL_BOX_PX.h
}

function hitsAny(spot: Spot, avoid: readonly AvoidRect[]): boolean {
  return avoid.some(
    (r) =>
      Math.abs(spot.x - (r.x + r.w / 2)) < (r.w + LABEL_BOX_PX.w) / 2 && Math.abs(spot.y - (r.y + r.h / 2)) < (r.h + LABEL_BOX_PX.h) / 2,
  )
}

/* A kept label with no free spot still shows, but under whatever panel it would cross. */
function belowPanels(spot: Spot, avoid: readonly AvoidRect[]): Spot {
  for (const r of [...avoid].sort((a, b) => a.y - b.y)) {
    if (hitsAny(spot, [r])) {
      spot.y = r.y + r.h + LABEL_BOX_PX.h / 2
    }
  }
  return spot
}

function spotFor(slot: number, x: number, y: number, reach: number, view: LabelView): Spot {
  const half = LABEL_BOX_PX.w / 2
  switch (slot) {
    case SLOT_ABOVE:
      return { x: clampX(x, view), y: clampY(y - reach, view) }
    case SLOT_BELOW:
      return { x: clampX(x, view), y: clampY(y + reach, view) }
    case SLOT_RIGHT:
      return { x: clampX(x + reach + half, view), y: clampY(y, view) }
    default:
      return { x: clampX(x - reach - half, view), y: clampY(y, view) }
  }
}

function slotOrder(preferred: number | undefined): number[] {
  const order: number[] = []
  if (preferred !== undefined) {
    order.push(preferred)
  }
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    if (slot !== preferred) {
      order.push(slot)
    }
  }
  return order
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
    shownSlots = new Map()
    return out
  }
  const previous = shownCalls
  const previousSlots = shownSlots
  const next = new Map<number, Shown>()
  const nextSlots = new Map<number, number>()
  const placed: Spot[] = []
  const formingOf = (g: Galaxy): boolean => g.established === false && g.uid !== keepUid
  const ordered = [...galaxies].sort(
    (a, b) =>
      (b.uid === keepUid ? 1 : 0) - (a.uid === keepUid ? 1 : 0) ||
      (formingOf(a) ? 1 : 0) - (formingOf(b) ? 1 : 0) ||
      b.stars - a.stars ||
      a.uid - b.uid,
  )
  let formingShown = 0
  for (const g of ordered) {
    if (out.length >= GALAXY_LABEL_MAX) {
      break
    }
    const forming = formingOf(g)
    if (forming && (far || formingShown >= FORMING_LABEL_MAX)) {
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
    if (x < -margin || y < -margin || x > view.viewW * ART_SCALE + margin || y > (view.freeH ?? view.viewH) * ART_SCALE + margin) {
      continue
    }
    const reach = Math.min(radiusPx, LABEL_REACH_MAX * Math.min(view.viewW, view.freeH ?? view.viewH) * ART_SCALE) + LABEL_GAP_PX * ART_SCALE
    let spot: Spot | null = null
    let slot = SLOT_ABOVE
    for (const candidate of slotOrder(previousSlots.get(g.uid))) {
      const here = spotFor(candidate, x, y, reach, view)
      if (!hitsAny(here, avoid) && !placed.some((p) => overlaps(p, here))) {
        spot = here
        slot = candidate
        break
      }
    }
    if (spot === null) {
      if (g.uid !== keepUid) {
        continue
      }
      spot = belowPanels(spotFor(SLOT_ABOVE, x, y, reach, view), avoid)
    }
    placed.push(spot)
    formingShown += forming ? 1 : 0
    nextSlots.set(g.uid, slot)
    const calls = Math.min(LABEL_FADE_CALLS, (previous.get(g.uid)?.calls ?? 0) + 1)
    next.set(g.uid, { calls, missed: 0 })
    const ramp = Math.min(1, calls / LABEL_FADE_CALLS)
    out.push({ uid: g.uid, name: forming ? FORMING_LABEL : g.name, x: spot.x, y: spot.y, radiusPx, alpha: alpha * ramp, forming })
  }
  for (const [uid, shown] of previous) {
    if (!next.has(uid) && shown.missed < LABEL_GRACE_CALLS) {
      next.set(uid, { calls: shown.calls, missed: shown.missed + 1 })
    }
  }
  shownCalls = next
  shownSlots = nextSlots
  return out
}
