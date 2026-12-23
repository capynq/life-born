import { type Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { ART_SCALE } from '../config'
import { MIN_MEMBERS } from '../galaxies/cluster'
import { GalaxyFrame, type Anchor, type FrameBodies, type GalaxyTrack } from '../galaxies/membership'
import type { Galaxy } from '../galaxies/tracker'
import { OUTLINE_BINS, TAU, binAngle, outlineVisibility, tidalRadius, profileOf, reachProfileOf, chaikin } from './galaxyOutlineProfile'
import { RING_SLACK } from './galaxyBorders.constants'
import { plotLine } from './galaxyOutlineRaster'
import type { Outline } from './galaxyOutlineProfile'

export const R_MIN_PX = 6

export const OUTLINE_LEN = OUTLINE_BINS + 2

export const APPEAR_MS = 400

export const DIM_STRENGTH = 0.4

export const REACH_STRENGTH = 1

const REACH_STEP = 2

export const REACH_FOCUS_MS = 400

export const RADIUS_EASE_MS = 500

export const CENTRE_EASE_MS = 250

export const MAX_REAL_STEP_MS = 100

export const PICK_MIN_VISIBLE = 0.1

export const PICK_PAD_PX = 6

const BORDER_COLOUR = C.teal

const SELECTED_COLOUR = C.cyan

export interface BorderStat {
  uid: number
  members: number
  mapped: number
  weightSum: number
  radiusPx: number
  maxRadiusPx: number
  reachMaxPx: number
  contours: number
  perimeterPx: number
  pixelsDrawn: number
  centreXPx: number
  centreYPx: number
  minXPx: number
  minYPx: number
  maxXPx: number
  maxYPx: number
}

/* The squared radii outside which no sample of a reach halo can light: it lights only past the outline and short of the reach, in the bins beside one whose reach stands past its outline. Null when none does. */
export function reachRing(disc: ArrayLike<number>, outer: ArrayLike<number>): { from2: number; to2: number } | null {
  let from = Infinity
  let to = 0
  for (let i0 = 0; i0 < disc.length; i0++) {
    const i1 = (i0 + 1) % disc.length
    if (outer[i0] > disc[i0] || outer[i1] > disc[i1]) {
      from = Math.min(from, disc[i0], disc[i1])
      to = Math.max(to, outer[i0], outer[i1])
    }
  }
  const lo = Math.max(0, from - RING_SLACK)
  const hi = to + RING_SLACK
  return to === 0 ? null : { from2: lo * lo, to2: hi * hi }
}

export class GalaxyBorders {
  private readonly frame = new GalaxyFrame()
  private readonly outlines = new Map<number, Outline>()
  private readonly outer = new Map<number, number>()
  private readonly shown = new Map<number, number>()
  private readonly target = new Float64Array(OUTLINE_LEN)
  private readonly ringA = new Float64Array(8 * OUTLINE_BINS)
  private readonly ringB = new Float64Array(8 * OUTLINE_BINS)
  private readonly reachDisc = new Float64Array(OUTLINE_BINS)
  private readonly reachOuter = new Float64Array(OUTLINE_BINS)
  private highlight: number | null = null
  private nowMs = 0
  private lastRealMs = Number.NaN
  private radiusAlpha = 0
  private centreAlpha = 0
  private focusAlpha = 0
  clockMs: () => number = () => performance.now()
  private readonly stats: BorderStat[] = []
  statsEnabled = false

  lastStats(): readonly BorderStat[] {
    return this.stats
  }

  outerCountOf(uid: number): number | undefined {
    return this.outer.get(uid)
  }

  update(view: FrameBodies, galaxies: readonly Galaxy[], linkWorld: number, nowMs: number, highlight: number | null, period = 0): void {
    this.frame.update(view, galaxies, nowMs, period)
    this.highlight = highlight
    this.nowMs = nowMs
    const realNow = this.clockMs()
    const realDt = Number.isNaN(this.lastRealMs) ? 0 : Math.min(MAX_REAL_STEP_MS, Math.max(0, realNow - this.lastRealMs))
    this.lastRealMs = realNow
    this.radiusAlpha = 1 - Math.exp(-realDt / RADIUS_EASE_MS)
    this.centreAlpha = 1 - Math.exp(-realDt / CENTRE_EASE_MS)
    this.focusAlpha = 1 - Math.exp(-realDt / REACH_FOCUS_MS)
    const byUid = new Map<number, Galaxy>()
    for (const g of galaxies) {
      byUid.set(g.uid, g)
    }
    const seen = new Set<number>()
    for (const track of this.frame.drawn) {
      seen.add(track.uid)
      const g = byUid.get(track.uid)
      this.ease(track, linkWorld, g === undefined ? Infinity : tidalRadius(g, galaxies, period), g?.members)
    }
    for (const uid of this.outlines.keys()) {
      if (!seen.has(uid)) {
        this.outlines.delete(uid)
        this.outer.delete(uid)
      }
    }
  }

  anchorOf(uid: number): Anchor | undefined {
    return this.frame.anchorOf(uid)
  }

  /* The galaxy whose drawn outline, widened by PICK_PAD_PX to take in its glow, holds the screen point, or null. The outline must have been drawn visibly in the last frame; where outlines overlap, the one the point sits deepest inside wins. */
  galaxyAt(camera: Camera, sx: number, sy: number): number | null {
    let best: number | null = null
    let bestDepth = Number.POSITIVE_INFINITY
    for (const [uid, visible] of this.shown) {
      const outline = this.outlines.get(uid)
      if (visible < PICK_MIN_VISIBLE || outline === undefined) {
        continue
      }
      const dx = sx - camera.worldToScreenX(outline.cx)
      const dy = sy - camera.worldToScreenY(outline.cy)
      const pos = ((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS - 0.5
      const b0 = Math.floor(pos)
      const frac = pos - b0
      const i0 = (b0 + OUTLINE_BINS) % OUTLINE_BINS
      const i1 = (i0 + 1) % OUTLINE_BINS
      const reach = Math.max(R_MIN_PX, (outline.shape[i0] + (outline.shape[i1] - outline.shape[i0]) * frac) * camera.zoom) + PICK_PAD_PX
      const depth = Math.hypot(dx, dy) / reach
      if (depth <= 1 && depth < bestDepth) {
        best = uid
        bestDepth = depth
      }
    }
    return best
  }

  private ease(track: GalaxyTrack, linkWorld: number, tidal: number, members: ReadonlySet<number> | undefined): void {
    let current = this.outlines.get(track.uid)
    if (current === undefined) {
      profileOf(track.px, track.py, track.n, track.cx, track.cy, linkWorld, this.target)
      this.target[OUTLINE_BINS] -= track.cx
      this.target[OUTLINE_BINS + 1] -= track.cy
      const goal = this.target.slice()
      current = {
        shape: goal.slice(),
        goal,
        reach: new Float64Array(OUTLINE_BINS),
        reachGoal: new Float64Array(OUTLINE_BINS),
        members,
        cx: track.cx + goal[OUTLINE_BINS],
        cy: track.cy + goal[OUTLINE_BINS + 1],
        focus: 0,
        bornMs: this.nowMs,
      }
      this.reachFor(track, linkWorld, tidal, current.cx, current.cy, goal, current.reachGoal)
      current.reach.set(current.reachGoal)
      this.outlines.set(track.uid, current)
    } else if (members !== undefined && members !== current.members) {
      profileOf(track.px, track.py, track.n, track.cx, track.cy, linkWorld, current.goal)
      current.goal[OUTLINE_BINS] -= track.cx
      current.goal[OUTLINE_BINS + 1] -= track.cy
      current.members = members
      this.reachFor(track, linkWorld, tidal, track.cx + current.goal[OUTLINE_BINS], track.cy + current.goal[OUTLINE_BINS + 1], current.goal, current.reachGoal)
    }
    const shape = current.shape
    for (let k = 0; k < OUTLINE_LEN; k++) {
      shape[k] += (current.goal[k] - shape[k]) * (k < OUTLINE_BINS ? this.radiusAlpha : this.centreAlpha)
    }
    for (let b = 0; b < OUTLINE_BINS; b++) {
      current.reach[b] += (current.reachGoal[b] - current.reach[b]) * this.radiusAlpha
    }
    current.cx = track.cx + shape[OUTLINE_BINS]
    current.cy = track.cy + shape[OUTLINE_BINS + 1]
    const focusTarget = track.uid === this.highlight ? 1 : 0
    current.focus += (focusTarget - current.focus) * this.focusAlpha
    this.countOuter(track, current)
  }

  private reachFor(track: GalaxyTrack, linkWorld: number, tidal: number, cx: number, cy: number, fallback: ArrayLike<number>, out: Float64Array): void {
    const kept = reachProfileOf(track.rx, track.ry, track.rn, cx, cy, linkWorld, tidal, out)
    if (kept === 0) {
      for (let b = 0; b < OUTLINE_BINS; b++) {
        out[b] = fallback[b]
      }
    }
  }

  private countOuter(track: GalaxyTrack, outline: Outline): void {
    const cx = outline.cx
    const cy = outline.cy
    let outside = 0
    const countOne = (x: number, y: number): void => {
      const dx = x - cx
      const dy = y - cy
      const b = Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS))
      if (Math.hypot(dx, dy) > outline.shape[b]) {
        outside++
      }
    }
    for (let k = 0; k < track.n; k++) {
      countOne(track.px[k], track.py[k])
    }
    for (let k = 0; k < track.on; k++) {
      countOne(track.ox[k], track.oy[k])
    }
    this.outer.set(track.uid, outside)
  }

  private appearOf(outline: Outline): number {
    return Math.min(1, Math.max(0, (this.nowMs - outline.bornMs) / APPEAR_MS))
  }

  draw(fb: Framebuffer, camera: Camera, fade: number, lod = 1): void {
    this.stats.length = 0
    this.shown.clear()
    if (fade <= 0) {
      return
    }
    for (const track of this.frame.drawn) {
      const outline = this.outlines.get(track.uid)
      if (track.galaxyCount < MIN_MEMBERS || outline === undefined) {
        continue
      }
      const appear = fade * this.appearOf(outline)
      const visible = outlineVisibility(this.maxRadiusCss(outline, camera), lod)
      this.shown.set(track.uid, appear * visible)
      this.drawOutline(fb, camera, track, outline, appear * visible)
      this.drawReach(fb, camera, outline, appear * lod * outline.focus)
    }
  }

  private maxRadiusCss(outline: Outline, camera: Camera): number {
    let maxShape = 0
    for (let b = 0; b < OUTLINE_BINS; b++) {
      maxShape = Math.max(maxShape, outline.shape[b])
    }
    return maxShape * camera.zoom * ART_SCALE
  }

  private drawOutline(fb: Framebuffer, camera: Camera, track: GalaxyTrack, outline: Outline, fade: number): void {
    const shape = outline.shape
    const cx = camera.worldToScreenX(outline.cx)
    const cy = camera.worldToScreenY(outline.cy)
    const ring = this.ringA
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    let radiusSum = 0
    let maxRadius = 0
    for (let b = 0; b < OUTLINE_BINS; b++) {
      const r = Math.max(R_MIN_PX, shape[b] * camera.zoom)
      const a = binAngle(b)
      const x = cx + Math.cos(a) * r
      const y = cy + Math.sin(a) * r
      ring[2 * b] = x
      ring[2 * b + 1] = y
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      radiusSum += r
      maxRadius = Math.max(maxRadius, r)
    }
    const onScreen = !(maxX < 0 || minX > camera.viewW || maxY < 0 || minY > camera.viewH)
    let perimeter = 0
    let drawn = 0
    const focused = track.uid === this.highlight
    const strength = focused ? fade : fade * DIM_STRENGTH * outline.focus
    if (onScreen && strength > 0) {
      let n = chaikin(ring, OUTLINE_BINS, this.ringB)
      n = chaikin(this.ringB, n, this.ringA)
      const points = this.ringA
      const colour = focused ? SELECTED_COLOUR : BORDER_COLOUR
      for (let s = 0; s < n; s++) {
        const t = (s + 1) % n
        const x0 = points[2 * s]
        const y0 = points[2 * s + 1]
        const x1 = points[2 * t]
        const y1 = points[2 * t + 1]
        perimeter += Math.hypot(x1 - x0, y1 - y0)
        drawn += plotLine(fb, x0, y0, x1, y1, colour, strength)
      }
    }
    if (this.statsEnabled) {
      let weightSum = 0
      for (let k = 0; k < track.n; k++) {
        weightSum += track.pw[k]
      }
      let reachMax = 0
      for (let b = 0; b < OUTLINE_BINS; b++) {
        reachMax = Math.max(reachMax, outline.reach[b] * camera.zoom)
      }
      this.stats.push({
        uid: track.uid,
        members: track.slots.size,
        mapped: track.n,
        weightSum,
        radiusPx: radiusSum / OUTLINE_BINS,
        maxRadiusPx: maxRadius,
        reachMaxPx: reachMax,
        contours: onScreen ? 1 : 0,
        perimeterPx: perimeter,
        pixelsDrawn: drawn,
        centreXPx: cx,
        centreYPx: cy,
        minXPx: minX,
        minYPx: minY,
        maxXPx: maxX,
        maxYPx: maxY,
      })
    }
  }

  private drawReach(fb: Framebuffer, camera: Camera, outline: Outline, strength: number): void {
    if (strength <= 0) {
      return
    }
    const shape = outline.shape
    const cx = camera.worldToScreenX(outline.cx)
    const cy = camera.worldToScreenY(outline.cy)
    let maxR = 0
    for (let b = 0; b < OUTLINE_BINS; b++) {
      const d = Math.max(R_MIN_PX, shape[b] * camera.zoom)
      const r = Math.max(d, outline.reach[b] * camera.zoom)
      this.reachDisc[b] = d
      this.reachOuter[b] = r
      maxR = Math.max(maxR, r)
    }
    if (cx + maxR < 0 || cx - maxR > camera.viewW || cy + maxR < 0 || cy - maxR > camera.viewH) {
      return
    }
    const ring = reachRing(this.reachDisc, this.reachOuter)
    if (ring === null) {
      return
    }
    const x0 = Math.max(0, Math.floor(cx - maxR))
    const x1 = Math.min(fb.width - 1, Math.ceil(cx + maxR))
    const y0 = Math.max(0, Math.floor(cy - maxR))
    const y1 = Math.min(fb.height - 1, Math.ceil(cy + maxR))
    for (let y = y0; y <= y1; y += REACH_STEP) {
      for (let x = x0; x <= x1; x += REACH_STEP) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        const d2 = dx * dx + dy * dy
        if (d2 < ring.from2 || d2 > ring.to2) {
          continue
        }
        const d = Math.hypot(dx, dy)
        const pos = ((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS - 0.5
        const b0 = Math.floor(pos)
        const frac = pos - b0
        const i0 = (b0 + OUTLINE_BINS) % OUTLINE_BINS
        const i1 = (i0 + 1) % OUTLINE_BINS
        const inner = this.reachDisc[i0] + (this.reachDisc[i1] - this.reachDisc[i0]) * frac
        const outer = this.reachOuter[i0] + (this.reachOuter[i1] - this.reachOuter[i0]) * frac
        if (d <= inner || d >= outer) {
          continue
        }
        const fall = 1 - (d - inner) / (outer - inner)
        fb.emit(x, y, BORDER_COLOUR, REACH_STEP * REACH_STEP * strength * REACH_STRENGTH * fall * fall)
      }
    }
  }
}
