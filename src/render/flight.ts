import { wrapDelta } from '../sim/period'
import type { ViewPose } from './camera'

export const GLIDE_MS = 600

export function easeInOut(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2
}

export const FLIGHT_RHO = 1.4
export const FLIGHT_MIN_MS = 1000
export const FLIGHT_MAX_MS = 5000
export const FLIGHT_BASE_MS = 700
export const FLIGHT_MS_PER_S = 320
const PURE_ZOOM_EPS = 1e-9
const DRIFT_RELEASE_FROM = 0.75
export const PIVOT_MIN_LOG = Math.log(2)

export interface FlyEnv {
  period: number
  viewMin: number
  minZoom: number
}

export interface Point2 {
  x: number
  y: number
}

export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

export function easeOut(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  return 1 - (1 - c) * (1 - c)
}

export const LEAD_MAX = 3

/* Progress along a flight that leaves at the speed it is handed (lead is that speed in units of the average) and
   comes to rest on arrival; lead 0 is the plain smoothstep, the start of a flight from standing. */
export function glideProgress(t: number, lead: number): number {
  const c = Math.min(1, Math.max(0, t))
  return lead * (c * c * c - 2 * c * c + c) + c * c * (3 - 2 * c)
}

export function glideSlope(t: number, lead: number): number {
  const c = Math.min(1, Math.max(0, t))
  return lead * (3 * c * c - 4 * c + 1) + 6 * c * (1 - c)
}

export function flightMs(pathLength: number): number {
  return Math.min(FLIGHT_MAX_MS, Math.max(FLIGHT_MIN_MS, FLIGHT_BASE_MS + FLIGHT_MS_PER_S * pathLength))
}

/* van Wijk & Nuij smooth zoom-and-pan: widths w are the world span of the short view side, u1 the travel distance.
   S is the path length in the perceptual metric, so the duration from S is a constant on-screen speed. */
export interface ZoomPath {
  S: number
  u1: number
  w0: number
  w1: number
  r0: number
  rho: number
  pure: boolean
  widest: number
}

export function zoomPath(w0: number, w1: number, u1: number, rho = FLIGHT_RHO): ZoomPath {
  if (!(u1 > PURE_ZOOM_EPS * Math.max(w0, w1))) {
    const S = Math.abs(Math.log(w1 / w0)) / rho
    return { S, u1: 0, w0, w1, r0: 0, rho, pure: true, widest: w1 > w0 ? S : 0 }
  }
  const rho2 = rho * rho
  const b0 = (w1 * w1 - w0 * w0 + rho2 * rho2 * u1 * u1) / (2 * w0 * rho2 * u1)
  const b1 = (w1 * w1 - w0 * w0 - rho2 * rho2 * u1 * u1) / (2 * w1 * rho2 * u1)
  const r0 = Math.asinh(-b0)
  const r1 = Math.asinh(-b1)
  const S = (r1 - r0) / rho
  return { S, u1, w0, w1, r0, rho, pure: false, widest: Math.min(S, Math.max(0, -r0 / rho)) }
}

export function zoomPathAt(path: ZoomPath, s: number, out: { f: number; w: number }): { f: number; w: number } {
  if (path.S <= 0) {
    out.f = 1
    out.w = path.w1
    return out
  }
  if (path.pure) {
    const k = s / path.S
    out.f = k
    out.w = path.w0 * Math.pow(path.w1 / path.w0, k)
    return out
  }
  const { rho, r0, w0 } = path
  const c0 = Math.cosh(r0)
  out.f = ((w0 / (rho * rho)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0))) / path.u1
  out.w = (w0 * c0) / Math.cosh(rho * s + r0)
  return out
}

export function panPathLength(screens: number): number {
  return zoomPath(1, 1, Math.abs(screens)).S
}

export function zoomPathLength(fromZoom: number, toZoom: number, offsetScreens = 0): number {
  return zoomPath(1, fromZoom / toZoom, Math.abs(offsetScreens)).S
}

/* The point that keeps its place on screen through a zoom from (c0, z0) to (c1, z1), as screen px from the view centre: q = (c0 - c1) z0 z1 / (z0 - z1). A flight that zooms by at least PIVOT_MIN_LOG about a point inside the view is one motion about that point, like a wheel held over it (LB-122). */
export function pivotOffset(c0: Point2, c1: Point2, z0: number, z1: number, out: Point2): Point2 | null {
  if (!(Math.abs(Math.log(z1 / z0)) >= PIVOT_MIN_LOG)) {
    return null
  }
  const k = (z0 * z1) / (z0 - z1)
  out.x = (c0.x - c1.x) * k
  out.y = (c0.y - c1.y) * k
  return out
}

export function pivotPoseAt(c0: Point2, c1: Point2, z0: number, z1: number, e: number, out: { x: number; y: number; zoom: number }): { x: number; y: number; zoom: number } {
  const zoom = z0 * Math.pow(z1 / z0, e)
  const k = (z0 * z1) / (z0 - z1)
  const shrink = 1 / z0 - 1 / zoom
  out.x = c0.x + (c0.x - c1.x) * k * shrink
  out.y = c0.y + (c0.y - c1.y) * k * shrink
  out.zoom = zoom
  return out
}

export class ViewGlide {
  private running = false
  private pivot = false
  private pivoting = false
  private readonly pivotAt: Point2 = { x: 0, y: 0 }
  private readonly pivotPose = { x: 0, y: 0, zoom: 1 }
  private startMs = 0
  private from: ViewPose = { x: 0, y: 0, zoom: 1 }
  private instant = false
  private offset: Point2 | null = null
  private origin: Point2 = { x: 0, y: 0 }
  private goalAt: Point2 | null = null
  private anchorAt: Point2 | null = null
  private path: ZoomPath | null = null
  private spanMs = GLIDE_MS
  private entrySpeed = 0
  private entryVx = 0
  private entryVy = 0
  private lead = 0
  private kickX = 0
  private kickY = 0
  private speedNow = 0
  private worldVx = 0
  private worldVy = 0
  private lastX = 0
  private lastY = 0
  private lastMs = 0
  private hasLast = false
  private entryMs = 0
  private anchorStart: Point2 | null = null
  private s = 0
  private readonly at = { f: 0, w: 1 }
  private wheel = 1
  private readonly goalSeen: Point2 = { x: 0, y: 0 }

  get active(): boolean {
    return this.running
  }

  get durationMs(): number {
    return this.spanMs
  }

  get planned(): boolean {
    return this.path !== null
  }

  /* The wheel's share of the zoom, on top of the path: see scaleBy. */
  get wheelScale(): number {
    return this.wheel
  }

  /* A wheel turned during the flight (LB-126): the zoom of every pose from now on, the arrival too, is scaled by the wheel, about the flight's target, so the target keeps the screen path the flight gives it while the view around it grows or shrinks at once. The path is not planned again. */
  scaleBy(factor: number, min: number, max: number): void {
    this.wheel = Math.min(max, Math.max(min, this.wheel * factor))
  }

  get pastWidest(): boolean {
    return this.path !== null && this.s >= this.path.widest
  }

  setInstant(on: boolean): void {
    this.instant = on
  }

  start(from: ViewPose, nowMs: number, anchor: Point2 | null = null, pivot = false): void {
    const live = this.running && this.path !== null
    this.wheel = 1
    this.pivot = pivot
    this.pivoting = false
    this.entrySpeed = live ? this.speedNow : 0
    this.entryVx = live ? this.worldVx : 0
    this.entryVy = live ? this.worldVy : 0
    this.entryMs = live ? this.lastMs : nowMs
    this.lead = 0
    this.kickX = 0
    this.kickY = 0
    this.speedNow = 0
    this.worldVx = 0
    this.worldVy = 0
    this.hasLast = false
    this.from = { x: from.x, y: from.y, zoom: from.zoom }
    this.offset = anchor === null ? null : { x: from.x - anchor.x, y: from.y - anchor.y }
    this.origin = { x: from.x, y: from.y }
    this.anchorAt = anchor === null ? null : { x: anchor.x, y: anchor.y }
    this.anchorStart = this.anchorAt
    this.goalAt = null
    this.path = null
    this.spanMs = GLIDE_MS
    this.s = 0
    this.startMs = nowMs
    this.running = true
  }

  cancel(): void {
    this.running = false
  }

  /* The path waits this long, up to now: see LongFrame. */
  delay(ms: number, nowMs: number): void {
    this.startMs = Math.min(nowMs, this.startMs + ms)
    this.lastMs = Math.min(nowMs, this.lastMs + ms)
  }

  step(nowMs: number, goal: ViewPose, env?: FlyEnv, anchor: Point2 | null = null): ViewPose | null {
    this.goalSeen.x = goal.x
    this.goalSeen.y = goal.y
    const pose = this.stepPath(nowMs, goal, env, anchor)
    const k = this.wheel
    if (pose === null || k === 1) {
      return pose
    }
    const g = this.goalSeen
    return { x: g.x + (pose.x - g.x) / k, y: g.y + (pose.y - g.y) / k, zoom: pose.zoom * k }
  }

  private stepPath(nowMs: number, goal: ViewPose, env?: FlyEnv, anchor: Point2 | null = null): ViewPose | null {
    if (!this.running) {
      return null
    }
    if (this.instant) {
      this.running = false
      return goal
    }
    if (env === undefined) {
      return this.legacyStep(nowMs, goal)
    }
    const p0 = this.startPoint(anchor, env.period)
    const g = this.unwrapGoal(goal, p0, env.period)
    this.goalSeen.x = g.x
    this.goalSeen.y = g.y
    if (this.path === null) {
      const viewMin = Math.max(env.viewMin, 1e-9)
      const q = this.pivot ? pivotOffset(p0, g, this.from.zoom, goal.zoom, this.pivotAt) : null
      this.pivoting = q !== null && Math.hypot(q.x, q.y) <= viewMin / 2
      this.path = zoomPath(viewMin / this.from.zoom, viewMin / goal.zoom, this.pivoting ? 0 : Math.hypot(g.x - p0.x, g.y - p0.y))
      this.spanMs = flightMs(this.path.S)
      if (!this.pivoting) {
        this.leave(g, p0, nowMs)
      }
    }
    const t = (nowMs - this.startMs) / this.spanMs
    if (t >= 1) {
      this.running = false
      this.s = this.path.S
      this.speedNow = 0
      return { x: g.x, y: g.y, zoom: goal.zoom }
    }
    this.s = this.path.S * glideProgress(t, this.lead)
    this.speedNow = (this.path.S * glideSlope(t, this.lead)) / this.spanMs
    if (this.pivoting) {
      const pose = pivotPoseAt(p0, g, this.from.zoom, goal.zoom, glideProgress(t, this.lead), this.pivotPose)
      this.trackVelocity(nowMs, pose.x, pose.y)
      return { x: pose.x, y: pose.y, zoom: Math.max(env.minZoom, pose.zoom) }
    }
    zoomPathAt(this.path, this.s, this.at)
    const zoom = (Math.max(env.viewMin, 1e-9) / this.at.w) * this.driftFactor(Math.hypot(g.x - p0.x, g.y - p0.y))
    const swing = this.spanMs * t * (1 - t) * (1 - t)
    const x = p0.x + (g.x - p0.x) * this.at.f + this.kickX * swing
    const y = p0.y + (g.y - p0.y) * this.at.f + this.kickY * swing
    this.trackVelocity(nowMs, x, y)
    return { x, y, zoom: Math.max(env.minZoom, zoom) }
  }

  /* A press that redirects a flight in motion keeps the speed and heading the camera already has, then eases into the
     new path, instead of snapping to a fixed start speed. The kick is the world velocity the new path lacks at its
     start, taken in the frame of the body the new flight rides (its anchor's motion since the last step of the old
     flight); it fades out by the arrival. */
  private leave(g: Point2, p0: Point2, nowMs: number): void {
    const path = this.path
    if (path === null) {
      return
    }
    const dt = nowMs - this.entryMs
    const was = this.anchorStart
    const now = this.anchorAt
    const frameVx = was !== null && now !== null && dt > 0 ? (now.x - was.x) / dt : 0
    const frameVy = was !== null && now !== null && dt > 0 ? (now.y - was.y) / dt : 0
    const need = path.S > 0 ? (this.entrySpeed * this.spanMs) / path.S : 0
    if (need > LEAD_MAX) {
      this.spanMs = (LEAD_MAX * path.S) / this.entrySpeed
    }
    this.lead = Math.min(LEAD_MAX, need)
    if (this.entrySpeed <= 0) {
      return
    }
    const probe = 1e-3
    zoomPathAt(path, path.S * glideProgress(probe, this.lead), this.at)
    this.kickX = this.entryVx - frameVx - ((g.x - p0.x) * this.at.f) / (probe * this.spanMs)
    this.kickY = this.entryVy - frameVy - ((g.y - p0.y) * this.at.f) / (probe * this.spanMs)
  }

  private trackVelocity(nowMs: number, x: number, y: number): void {
    if (this.hasLast && nowMs > this.lastMs) {
      const dt = nowMs - this.lastMs
      this.worldVx = (x - this.lastX) / dt
      this.worldVy = (y - this.lastY) / dt
    }
    this.lastX = x
    this.lastY = y
    this.lastMs = nowMs
    this.hasLast = true
  }

  /* The path is frozen at launch; if the two ends drift apart while flying, widen the view by the same ratio so the
     goal stays in sight, and hand that back over the last quarter so the flight still lands on the planned zoom. */
  private driftFactor(gap: number): number {
    const path = this.path
    if (path === null || path.pure || path.S <= 0 || !(gap > path.u1)) {
      return 1
    }
    const hold = 1 - smoothstep((this.s / path.S - DRIFT_RELEASE_FROM) / (1 - DRIFT_RELEASE_FROM))
    return Math.pow(path.u1 / gap, hold)
  }

  private startPoint(anchor: Point2 | null, period: number): Point2 {
    if (this.offset === null || anchor === null || this.anchorAt === null) {
      return this.origin
    }
    this.anchorAt = this.unwrap(this.anchorAt, anchor, period)
    this.origin = { x: this.anchorAt.x + this.offset.x, y: this.anchorAt.y + this.offset.y }
    return this.origin
  }

  /* The first goal is taken as its image nearest the start, so a goal handed in another image of the box is not flown to the long way round; later goals follow the first without a jump. */
  private unwrapGoal(goal: ViewPose, start: Point2, period: number): Point2 {
    this.goalAt = this.unwrap(this.goalAt ?? start, goal, period)
    return this.goalAt
  }

  private unwrap(last: Point2, next: Point2, period: number): Point2 {
    if (period <= 0) {
      return { x: next.x, y: next.y }
    }
    return { x: last.x + wrapDelta(next.x - last.x, period), y: last.y + wrapDelta(next.y - last.y, period) }
  }

  private legacyStep(nowMs: number, goal: ViewPose): ViewPose {
    const t = Math.min(1, Math.max(0, (nowMs - this.startMs) / GLIDE_MS))
    const e = easeInOut(t)
    if (t >= 1) {
      this.running = false
    }
    const f = this.from
    return { x: f.x + (goal.x - f.x) * e, y: f.y + (goal.y - f.y) * e, zoom: f.zoom * Math.pow(goal.zoom / f.zoom, e) }
  }
}
