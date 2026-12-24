import { type Camera } from './camera'
import { ART_SCALE } from '../config'
import { MIN_MEMBERS } from '../galaxies/cluster'
import { GalaxyFrame, type Anchor, type FrameBodies, type GalaxyTrack } from '../galaxies/membership'
import type { Galaxy } from '../galaxies/tracker'
import { fartherThan } from './period'
import { OUTLINE_BINS, TAU, binAngle, outlineVisibility, tidalRadius, profileOf, reachProfileOf } from './galaxyOutlineProfile'
import type { Outline } from './galaxyOutlineProfile'

export const R_MIN_PX = 6

export const OUTLINE_LEN = OUTLINE_BINS + 2

export const APPEAR_MS = 400

export const REACH_FOCUS_MS = 400

/* A galaxy lit less than this is not lit. */
export const LIT_LEAST = 0.004

export const RADIUS_EASE_MS = 500

export const CENTRE_EASE_MS = 250

export const MAX_REAL_STEP_MS = 100

export const PICK_MIN_VISIBLE = 0.1

export const PICK_PAD_PX = 6

export interface BorderStat {
  uid: number
  members: number
  mapped: number
  weightSum: number
  radiusPx: number
  maxRadiusPx: number
  reachMaxPx: number
  contours: number
  /* How far it is lit by being pointed at or chosen, 0 to 1. */
  lit: number
  centreXPx: number
  centreYPx: number
  minXPx: number
  minYPx: number
  maxXPx: number
  maxYPx: number
}

/* How many of the points lie past the outline in their direction. */
function outsideOf(outline: Outline, xs: ArrayLike<number>, ys: ArrayLike<number>, n: number): number {
  let outside = 0
  for (let k = 0; k < n; k++) {
    const dx = xs[k] - outline.cx
    const dy = ys[k] - outline.cy
    const b = Math.min(OUTLINE_BINS - 1, Math.floor(((Math.atan2(dy, dx) + Math.PI) / TAU) * OUTLINE_BINS))
    if (fartherThan(dx, dy, outline.shape[b])) {
      outside++
    }
  }
  return outside
}

/* The unseen outline of each galaxy (LB-140: none is drawn): what the pointer finds a galaxy by, how far each is lit by being pointed at or chosen, and the reach that shapes the light round its body. */
export class GalaxyBorders {
  private readonly frame = new GalaxyFrame()
  private readonly outlines = new Map<number, Outline>()
  private readonly outer = new Map<number, number>()
  private readonly shown = new Map<number, number>()
  private readonly target = new Float64Array(OUTLINE_LEN)
  private readonly lit: Outline[] = []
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
    this.lit.length = 0
    for (const o of this.outlines.values()) {
      if (o.focus > LIT_LEAST) {
        this.lit.push(o)
      }
    }
  }

  /* A frame in which nothing of a galaxy is seen and no update is due. */
  hold(view: FrameBodies, period: number): void {
    this.frame.hold(view, period)
  }

  /* What the light round a galaxy's body is shaped by: how far it is lit, and the reach of its stars. */
  edgeOf(uid: number): Outline | undefined {
    return this.outlines.get(uid)
  }

  /* How far a star stands back for a lit galaxy it is not a member of, 0 to 1. The shares of a galaxy coming in and of one going out add up to one, so a pick that moves from one to another holds the rest still. */
  standBack(id: number): number {
    let sum = 0
    for (const o of this.lit) {
      sum += o.members?.has(id) === true ? 0 : o.focus
    }
    return Math.min(1, sum)
  }

  anchorOf(uid: number): Anchor | undefined {
    return this.frame.anchorOf(uid)
  }

  /* The galaxy whose outline, widened by PICK_PAD_PX, holds the screen point, or null. The galaxy must have been shown visibly in the last frame; where outlines overlap, the one the point sits deepest inside wins. */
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
    this.outer.set(track.uid, outsideOf(outline, track.px, track.py, track.n) + outsideOf(outline, track.ox, track.oy, track.on))
  }

  private appearOf(outline: Outline): number {
    return Math.min(1, Math.max(0, (this.nowMs - outline.bornMs) / APPEAR_MS))
  }

  /* Notes which galaxies can be found by their outline in this frame, and how far each shows. */
  show(camera: Camera, fade: number, lod = 1): void {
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
      if (this.statsEnabled) {
        this.stats.push(this.statOf(camera, track, outline))
      }
    }
  }

  private maxRadiusCss(outline: Outline, camera: Camera): number {
    let maxShape = 0
    for (let b = 0; b < OUTLINE_BINS; b++) {
      maxShape = Math.max(maxShape, outline.shape[b])
    }
    return maxShape * camera.zoom * ART_SCALE
  }

  private statOf(camera: Camera, track: GalaxyTrack, outline: Outline): BorderStat {
    const cx = camera.worldToScreenX(outline.cx)
    const cy = camera.worldToScreenY(outline.cy)
    const stat: BorderStat = { uid: track.uid, members: track.slots.size, mapped: track.n, weightSum: 0, radiusPx: 0, maxRadiusPx: 0, reachMaxPx: 0, contours: 0, lit: outline.focus, centreXPx: cx, centreYPx: cy, minXPx: Infinity, minYPx: Infinity, maxXPx: -Infinity, maxYPx: -Infinity }
    for (let b = 0; b < OUTLINE_BINS; b++) {
      const r = Math.max(R_MIN_PX, outline.shape[b] * camera.zoom)
      const x = cx + Math.cos(binAngle(b)) * r
      const y = cy + Math.sin(binAngle(b)) * r
      stat.minXPx = Math.min(stat.minXPx, x)
      stat.maxXPx = Math.max(stat.maxXPx, x)
      stat.minYPx = Math.min(stat.minYPx, y)
      stat.maxYPx = Math.max(stat.maxYPx, y)
      stat.radiusPx += r / OUTLINE_BINS
      stat.maxRadiusPx = Math.max(stat.maxRadiusPx, r)
      stat.reachMaxPx = Math.max(stat.reachMaxPx, outline.reach[b] * camera.zoom)
    }
    stat.contours = stat.maxXPx < 0 || stat.minXPx > camera.viewW || stat.maxYPx < 0 || stat.minYPx > camera.viewH ? 0 : 1
    for (let k = 0; k < track.n; k++) {
      stat.weightSum += track.pw[k]
    }
    return stat
  }
}
