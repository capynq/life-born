import { isStellar, massWeight } from './cluster'
import { fartherThan, nearImage } from '../render/period'
import { MERGE_MIN_MEMBERS, type Galaxy } from './tracker'

export const EASE_MS = 1000
export const RATIO_MIN = 0.5
export const RATIO_MAX = 2
export const MIN_DRAW_WEIGHT = 0.01
const MAX_STEP_MS = 100
/* In the expanding box members are bound stars, some far out on wide orbits; the outline and centre use those within OUTLINE_REACH galaxy radii. */
export const OUTLINE_REACH = 2
export const REACH_EXTENT = 4

export interface FrameBodies {
  count: number
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  id?: ArrayLike<number>
  mass?: ArrayLike<number>
}

export interface Anchor {
  x: number
  y: number
  presence: number
}

interface Slot {
  id: number
  weight: number
  live: boolean
  mass: number
}

function grow(array: Float64Array<ArrayBuffer>, n: number): Float64Array<ArrayBuffer> {
  return array.length >= n ? array : new Float64Array(Math.max(n, array.length * 2))
}

function growInt(array: Int32Array<ArrayBuffer>, n: number): Int32Array<ArrayBuffer> {
  return array.length >= n ? array : new Int32Array(Math.max(n, array.length * 2))
}

export class GalaxyTrack {
  readonly slots = new Map<number, Slot>()
  active = false
  announced = false
  hasCentre = false
  cx = 0
  cy = 0
  meanMass = 1
  galaxyCount = 0
  presence = 0
  n = 0
  px = new Float64Array(0)
  py = new Float64Array(0)
  pw = new Float64Array(0)
  far = new Int32Array(0)
  farN = 0
  radius = 0
  rx = new Float64Array(0)
  ry = new Float64Array(0)
  rn = 0
  ox = new Float64Array(0)
  oy = new Float64Array(0)
  on = 0

  constructor(readonly uid: number) {}
}

export class GalaxyFrame {
  private readonly tracks = new Map<number, GalaxyTrack>()
  private readonly drawnTracks: GalaxyTrack[] = []
  private stellarIds = new Float64Array(0)
  private stellarSrc = new Int32Array(0)
  private stellarCount = 0
  private readonly lookup = new Map<number, number>()
  private lastMs = Number.NaN
  private held: { view: FrameBodies; period: number; scanned: boolean; centred: Set<number> } | null = null

  get drawn(): readonly GalaxyTrack[] {
    return this.drawnTracks
  }

  update(view: FrameBodies, galaxies: readonly Galaxy[], nowMs: number, period = 0): void {
    this.held = null
    const dtMs = this.elapsedMs(nowMs)
    this.scan(view)
    for (const t of this.tracks.values()) {
      t.active = false
    }
    for (const g of galaxies) {
      this.gather(view, g, period)
    }
    this.drawnTracks.length = 0
    for (const t of this.tracks.values()) {
      this.ease(t, dtMs)
      if (t.slots.size === 0 && !t.active) {
        this.tracks.delete(t.uid)
        continue
      }
      this.collect(view, t, period)
      if (t.active && t.announced && t.n > 0) {
        this.drawnTracks.push(t)
      }
    }
  }

  /* A frame between two updates: only the centres that are asked for move on with their stars. */
  hold(view: FrameBodies, period: number): void {
    this.held = { view, period, scanned: false, centred: new Set() }
  }

  anchorOf(uid: number): Anchor | undefined {
    const t = this.tracks.get(uid)
    if (t === undefined || !t.active || !t.hasCentre) {
      return undefined
    }
    if (this.held !== null && !this.held.centred.has(uid)) {
      this.held.centred.add(uid)
      this.recentre(t, this.held)
    }
    return { x: t.cx, y: t.cy, presence: t.presence }
  }

  private recentre(t: GalaxyTrack, held: { view: FrameBodies; period: number; scanned: boolean }): void {
    const { view, period } = held
    if (!held.scanned) {
      held.scanned = true
      this.scan(view)
    }
    let weight = 0
    let sx = 0
    let sy = 0
    for (const slot of t.slots.values()) {
      const k = slot.live ? this.lookup.get(slot.id) : undefined
      if (k === undefined) {
        continue
      }
      const i = this.stellarSrc[k]
      const w = massWeight(view.mass ? view.mass[i] : 0)
      weight += w
      sx += w * nearImage(view.x[i], t.cx, period)
      sy += w * nearImage(view.y[i], t.cy, period)
    }
    if (weight > 0) {
      t.cx = sx / weight
      t.cy = sy / weight
    }
  }

  private elapsedMs(nowMs: number): number {
    const dt = Number.isNaN(this.lastMs) ? 0 : Math.min(MAX_STEP_MS, Math.max(0, nowMs - this.lastMs))
    this.lastMs = nowMs
    return dt
  }

  private scan(view: FrameBodies): void {
    const n = view.count
    this.stellarIds = grow(this.stellarIds, n)
    this.stellarSrc = growInt(this.stellarSrc, n)
    let m = 0
    let changed = false
    for (let i = 0; i < n; i++) {
      if (!isStellar(view.kind[i])) {
        continue
      }
      const id = view.id ? view.id[i] : i
      if (m >= this.stellarCount || this.stellarIds[m] !== id) {
        changed = true
      }
      this.stellarIds[m] = id
      this.stellarSrc[m] = i
      m++
    }
    if (m !== this.stellarCount) {
      changed = true
    }
    this.stellarCount = m
    if (changed) {
      this.lookup.clear()
      for (let k = 0; k < m; k++) {
        this.lookup.set(this.stellarIds[k], k)
      }
    }
  }

  private gather(view: FrameBodies, g: Galaxy, period: number): void {
    let t = this.tracks.get(g.uid)
    if (t === undefined) {
      t = new GalaxyTrack(g.uid)
      this.tracks.set(g.uid, t)
    }
    t.active = true
    t.galaxyCount = g.count
    if (g.established === true && g.count >= MERGE_MIN_MEMBERS) {
      t.announced = true
    }
    for (const slot of t.slots.values()) {
      slot.live = false
    }
    let weight = 0
    let sx = 0
    let sy = 0
    let massSum = 0
    let count = 0
    const reach = period > 0 ? OUTLINE_REACH * g.radius : Infinity
    const refX = t.hasCentre ? nearImage(t.cx, g.cx, period) : g.cx
    const refY = t.hasCentre ? nearImage(t.cy, g.cy, period) : g.cy
    t.far = growInt(t.far, g.members.size)
    let far = 0
    for (const id of g.members) {
      const k = this.lookup.get(id)
      if (k === undefined) {
        continue
      }
      const i = this.stellarSrc[k]
      if (reach < Infinity && fartherThan(nearImage(view.x[i], refX, period) - refX, nearImage(view.y[i], refY, period) - refY, reach)) {
        if (!t.slots.has(id)) {
          t.far[far++] = i
        }
        continue
      }
      const w = massWeight(view.mass ? view.mass[i] : 0)
      weight += w
      sx += w * nearImage(view.x[i], refX, period)
      sy += w * nearImage(view.y[i], refY, period)
      massSum += w
      count++
      let slot = t.slots.get(id)
      if (slot === undefined) {
        slot = { id, weight: 0, live: false, mass: w }
        t.slots.set(id, slot)
      }
      slot.live = true
      slot.mass = w
    }
    t.farN = far
    t.radius = g.radius
    t.hasCentre = count > 0
    if (count > 0) {
      t.cx = sx / weight
      t.cy = sy / weight
      t.meanMass = massSum / count
    }
  }

  private ease(t: GalaxyTrack, dtMs: number): void {
    const step = dtMs / EASE_MS
    let presence = 0
    let live = 0
    for (const slot of t.slots.values()) {
      const target = t.active && slot.live ? 1 : 0
      if (slot.weight < target) {
        slot.weight = Math.min(target, slot.weight + step)
      } else {
        slot.weight = Math.max(target, slot.weight - step)
      }
      if (target === 0 && slot.weight <= 0) {
        t.slots.delete(slot.id)
        continue
      }
      if (target === 1) {
        presence += slot.weight
        live++
      }
    }
    t.presence = live > 0 ? presence / live : 0
  }

  private collect(view: FrameBodies, t: GalaxyTrack, period: number): void {
    t.px = grow(t.px, t.slots.size)
    t.py = grow(t.py, t.slots.size)
    t.pw = grow(t.pw, t.slots.size)
    let n = 0
    for (const slot of t.slots.values()) {
      if (slot.weight < MIN_DRAW_WEIGHT) {
        continue
      }
      const k = this.lookup.get(slot.id)
      if (k === undefined) {
        continue
      }
      const i = this.stellarSrc[k]
      const ratio = Math.min(RATIO_MAX, Math.max(RATIO_MIN, Math.sqrt(slot.mass / t.meanMass)))
      t.px[n] = nearImage(view.x[i], t.cx, period)
      t.py[n] = nearImage(view.y[i], t.cy, period)
      t.pw[n] = slot.weight * ratio
      n++
    }
    t.n = n
    const far = t.active ? t.farN : 0
    t.rx = grow(t.rx, n + far)
    t.ry = grow(t.ry, n + far)
    for (let k = 0; k < n; k++) {
      t.rx[k] = t.px[k]
      t.ry[k] = t.py[k]
    }
    t.ox = grow(t.ox, far)
    t.oy = grow(t.oy, far)
    for (let k = 0; k < far; k++) {
      const i = t.far[k]
      t.ox[k] = nearImage(view.x[i], t.cx, period)
      t.oy[k] = nearImage(view.y[i], t.cy, period)
    }
    t.on = far
    const extent = REACH_EXTENT * t.radius
    let rn = n
    for (let k = 0; k < far; k++) {
      const i = t.far[k]
      const x = nearImage(view.x[i], t.cx, period)
      const y = nearImage(view.y[i], t.cy, period)
      if (fartherThan(x - t.cx, y - t.cy, extent)) {
        continue
      }
      t.rx[rn] = x
      t.ry[rn] = y
      rn++
    }
    t.rn = rn
  }
}
