import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from '../render/camera'
import { nearImage } from '../render/period'
import { ART_SCALE } from '../config'
import { EdgeMarkers } from '../ui/edgeMarkers'
import type { TipLayer } from '../ui/tooltip'

export const EDGE_MAX = 6
export const EDGE_INSET_ART = 12

export interface Point2D {
  x: number
  y: number
}

export type AnchorOf = (uid: number) => Point2D | undefined

export interface EdgeSlot {
  uid: number
  name: string
  count: number
  hot: boolean
  sx: number
  sy: number
  x: number
  y: number
  angle: number
  vertical: boolean
}

export function galaxyWorldInto(g: Galaxy, camera: Pick<Camera, 'x' | 'y'>, period: number, anchorOf: AnchorOf, out: Point2D): Point2D {
  const anchor = anchorOf(g.uid)
  if (anchor !== undefined) {
    out.x = anchor.x
    out.y = anchor.y
  } else {
    out.x = nearImage(g.cx, camera.x, period)
    out.y = nearImage(g.cy, camera.y, period)
  }
  return out
}

export function isOffScreen(sx: number, sy: number, viewW: number, viewH: number): boolean {
  return sx < 0 || sy < 0 || sx > viewW || sy > viewH
}

export function edgePoint(slot: EdgeSlot, viewW: number, viewH: number, inset: number): void {
  const cx = viewW / 2
  const cy = viewH / 2
  const dx = slot.sx - cx
  const dy = slot.sy - cy
  const halfW = Math.max(0, cx - inset)
  const halfH = Math.max(0, cy - inset)
  const tx = dx === 0 ? Number.POSITIVE_INFINITY : halfW / Math.abs(dx)
  const ty = dy === 0 ? Number.POSITIVE_INFINITY : halfH / Math.abs(dy)
  const t = Math.min(tx, ty)
  slot.x = cx + dx * t
  slot.y = cy + dy * t
  slot.angle = (Math.atan2(dy, dx) * 180) / Math.PI
  slot.vertical = Math.abs(dx) * halfH > Math.abs(dy) * halfW
}

function rankOf(slot: EdgeSlot): number {
  return slot.hot ? Number.POSITIVE_INFINITY : slot.count
}

function copyInto(dst: EdgeSlot, src: EdgeSlot): void {
  dst.uid = src.uid
  dst.name = src.name
  dst.count = src.count
  dst.hot = src.hot
  dst.sx = src.sx
  dst.sy = src.sy
}

function emptySlot(): EdgeSlot {
  return { uid: 0, name: '', count: 0, hot: false, sx: 0, sy: 0, x: 0, y: 0, angle: 0, vertical: false }
}

export interface GalaxyEdgesDeps {
  camera: Camera
  galaxies: { readonly list: readonly Galaxy[] }
  anchorOf: AnchorOf
  onPick: (uid: number) => void
  panels: () => Element[]
  hot?: (uid: number, at: number) => boolean
}

export class GalaxyEdges {
  private readonly view: EdgeMarkers
  private readonly slots: EdgeSlot[] = Array.from({ length: EDGE_MAX }, emptySlot)
  private readonly probe: EdgeSlot = emptySlot()
  private readonly point: Point2D = { x: 0, y: 0 }
  private readonly d: GalaxyEdgesDeps

  constructor(parent: HTMLElement, tips: TipLayer, deps: GalaxyEdgesDeps) {
    this.d = deps
    this.view = new EdgeMarkers(parent, tips, deps.onPick, deps.panels)
  }

  update(period: number | null, hidden: boolean, at: number): void {
    const { camera, galaxies, anchorOf } = this.d
    if (hidden || period === null) {
      this.view.hide()
      return
    }
    let n = 0
    for (const g of galaxies.list) {
      if (g.established === false) {
        continue
      }
      galaxyWorldInto(g, camera, period, anchorOf, this.point)
      const sx = camera.worldToScreenX(this.point.x)
      const sy = camera.worldToScreenY(this.point.y)
      if (!isOffScreen(sx, sy, camera.viewW, camera.viewH)) {
        continue
      }
      this.probe.uid = g.uid
      this.probe.name = g.name
      this.probe.count = g.count
      this.probe.hot = this.d.hot?.(g.uid, at) === true
      this.probe.sx = sx
      this.probe.sy = sy
      n = this.insert(n)
    }
    for (let k = 0; k < n; k++) {
      edgePoint(this.slots[k], camera.viewW, camera.viewH, EDGE_INSET_ART)
    }
    this.view.show(this.slots, n, at, EDGE_INSET_ART * ART_SCALE)
  }

  private insert(n: number): number {
    if (n === EDGE_MAX && !this.probe.hot && this.probe.count <= this.slots[EDGE_MAX - 1].count) {
      return n
    }
    let pos = Math.min(n, EDGE_MAX - 1)
    while (pos > 0 && rankOf(this.slots[pos - 1]) < rankOf(this.probe)) {
      copyInto(this.slots[pos], this.slots[pos - 1])
      pos--
    }
    copyInto(this.slots[pos], this.probe)
    return Math.min(n + 1, EDGE_MAX)
  }
}
