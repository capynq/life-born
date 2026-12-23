import { MIN_MEMBERS } from '../galaxies/cluster'
import { wrapDelta } from '../sim/period'
import type { Camera, ViewPose } from './camera'
import { nearImage } from './period'

export const GALAXY_FRAME_FRACTION = 0.86
export const AUTO_FRAME_EASE_MS = 1400
export const AUTO_FRAME_SETTLE_PX = 0.25

export interface FrameGalaxy {
  cx: number
  cy: number
  radius: number
}

export interface FrameView {
  viewW: number
  viewH: number
  minZoom: number
  maxZoom: number
  period: number
}

export function framedGalaxies<T extends FrameGalaxy & { count: number; established?: boolean }>(list: readonly T[], minMembers: number): T[] {
  return list.filter((g) => g.count >= minMembers && g.established !== false && g.radius > 0)
}

function centreOf(values: readonly number[], period: number): number {
  if (period <= 0) {
    return values.reduce((sum, v) => sum + v, 0) / values.length
  }
  let sin = 0
  let cos = 0
  for (const v of values) {
    const a = (v / period) * 2 * Math.PI
    sin += Math.sin(a)
    cos += Math.cos(a)
  }
  const mean = (Math.atan2(sin, cos) / (2 * Math.PI)) * period
  const first = values[0]
  return first + wrapDelta(mean - first, period)
}

/* The pose that shows every established galaxy: the nearest images around their circular mean, so a cluster that
   straddles the box edge is not split, boxed with each galaxy's radius, then capped by the camera's own zoom range. */
export function galaxyFramePose(list: readonly FrameGalaxy[], view: FrameView): ViewPose | null {
  if (list.length === 0) {
    return null
  }
  const cx = centreOf(list.map((g) => g.cx), view.period)
  const cy = centreOf(list.map((g) => g.cy), view.period)
  let left = Infinity
  let right = -Infinity
  let top = Infinity
  let bottom = -Infinity
  for (const g of list) {
    const x = nearImage(g.cx, cx, view.period)
    const y = nearImage(g.cy, cy, view.period)
    left = Math.min(left, x - g.radius)
    right = Math.max(right, x + g.radius)
    top = Math.min(top, y - g.radius)
    bottom = Math.max(bottom, y + g.radius)
  }
  const width = Math.max(right - left, 1e-9)
  const height = Math.max(bottom - top, 1e-9)
  const fit = Math.min((view.viewW * GALAXY_FRAME_FRACTION) / width, (view.viewH * GALAXY_FRAME_FRACTION) / height)
  return { x: (left + right) / 2, y: (top + bottom) / 2, zoom: Math.min(view.maxZoom, Math.max(view.minZoom, fit)) }
}

export function galaxiesOnScreen(list: readonly FrameGalaxy[], pose: ViewPose, view: FrameView): number {
  let seen = 0
  for (const g of list) {
    const x = (nearImage(g.cx, pose.x, view.period) - pose.x) * pose.zoom + view.viewW / 2
    const y = (nearImage(g.cy, pose.y, view.period) - pose.y) * pose.zoom + view.viewH / 2
    if (x >= 0 && x <= view.viewW && y >= 0 && y <= view.viewH) {
      seen++
    }
  }
  return seen
}

/* A saved view is kept when it still shows a galaxy or the selected body; an empty one is re-framed like Reset view. */
export function keepSavedView(saved: ViewPose, hasSelection: boolean, list: readonly FrameGalaxy[], view: FrameView): boolean {
  return hasSelection || galaxiesOnScreen(list, saved, view) > 0
}

/* The default framing follows the galaxies as space expands until the player touches the camera. */
export class AutoFrame {
  private on = true

  get active(): boolean {
    return this.on
  }

  engage(): void {
    this.on = true
  }

  release(): void {
    this.on = false
  }

  ease(pose: ViewPose, target: ViewPose, dtMs: number, view: FrameView): ViewPose {
    const k = 1 - Math.exp(-Math.max(0, dtMs) / AUTO_FRAME_EASE_MS)
    const tx = nearImage(target.x, pose.x, view.period)
    const ty = nearImage(target.y, pose.y, view.period)
    const zoom = pose.zoom * Math.pow(target.zoom / pose.zoom, k)
    const next = { x: pose.x + (tx - pose.x) * k, y: pose.y + (ty - pose.y) * k, zoom }
    const remaining = Math.hypot(tx - next.x, ty - next.y) * zoom
    const zoomGap = Math.abs(Math.log(target.zoom / zoom)) * Math.min(view.viewW, view.viewH)
    return remaining < AUTO_FRAME_SETTLE_PX && zoomGap < AUTO_FRAME_SETTLE_PX ? { x: tx, y: ty, zoom: target.zoom } : next
  }
}

/* A pose the finale asks for in place of the default framing; null leaves the framing as it is. Any release of the framing (the player's own move) drops it. */
export type FramingGuide = (current: ViewPose) => ViewPose | null

type Listed = FrameGalaxy & { count: number; established?: boolean }

/* The camera's framing of the galaxies: the home view, the default that keeps up with the expansion until the player
   touches the camera, and the check of a resumed view. Everything here reads the camera it is given and nothing else. */
export class ViewFraming {
  private readonly auto = new AutoFrame()
  private guide: FramingGuide | null = null
  private lastAt = 0
  /* The covered rows the home view was fitted with: a card that opens later leaves the default framing's zoom alone. */
  private room = 0

  constructor(
    private readonly camera: Camera,
    private readonly galaxies: () => readonly Listed[],
    private readonly fit: (covered: number) => number,
    private resumeSelected: boolean | null,
  ) {}

  release(): void {
    this.auto.release()
    this.guide = null
  }

  get tracking(): boolean {
    return this.auto.active
  }

  setGuide(guide: FramingGuide | null): void {
    this.guide = guide
  }

  /* `covered` is what will be on the screen: the camera's, or nothing when the card is about to close. */
  home(covered = this.camera.covered): void {
    const camera = this.camera
    this.room = covered
    camera.place(0, 0, this.fit(this.room))
    const pose = this.pose()
    if (pose !== null) {
      camera.setPose(pose)
    }
    this.auto.engage()
  }

  step(at: number, epoch: string | null, busy: boolean): void {
    const dt = at - this.lastAt
    this.lastAt = at
    this.room = Math.min(this.room, this.camera.covered)
    if (this.resumeSelected !== null && epoch !== null) {
      const selected = this.resumeSelected
      this.resumeSelected = null
      const shown = framedGalaxies(this.galaxies(), MIN_MEMBERS)
      if (shown.length > 0 && !keepSavedView(this.camera.pose(), selected, shown, this.view(this.camera.maxZoom))) {
        this.home()
      } else {
        this.auto.release()
      }
    }
    if (busy) {
      this.auto.release()
    }
    const guided = this.guide !== null && !busy ? this.guide(this.camera.pose()) : null
    if (guided !== null) {
      this.camera.setPose(guided)
      return
    }
    const target = this.auto.active && epoch === 'cosmos' ? this.pose() : null
    if (target !== null) {
      this.camera.setPose(this.auto.ease(this.camera.pose(), target, dt, this.view(this.camera.maxZoom)))
    }
  }

  private view(maxZoom: number): FrameView {
    const { viewW, viewH, minZoom, period } = this.camera
    return { viewW, viewH: viewH - this.room, minZoom, maxZoom, period }
  }

  private pose(): ViewPose | null {
    const cap = Math.max(this.camera.minZoom, Math.min(this.camera.maxZoom, this.fit(this.room)))
    return galaxyFramePose(framedGalaxies(this.galaxies(), MIN_MEMBERS), this.view(cap))
  }
}
