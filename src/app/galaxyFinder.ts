import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from '../render/camera'
import { nearImage } from '../render/period'
import type { GalaxyForms } from '../render/galaxyFormDraw'
import { shownMorph } from './galaxyKind'
import { galaxyRows, GalaxyList, GALAXY_LIST_REFRESH_MS } from '../ui/galaxyList'
import type { RareFinder } from './rare/rareFinder'
import type { FrameData } from '../worker/protocol'

export interface Point2D {
  x: number
  y: number
}

export type AnchorOf = (uid: number) => Point2D | undefined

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

export interface GalaxyFinderDeps {
  camera: Camera
  galaxies: { readonly list: readonly Galaxy[] }
  anchorOf: AnchorOf
  selector: { selectGalaxy(uid: number): void }
  cam: { flyToSelection(): void }
  selectedUid: () => number | null
  recordStars?: (uid: number) => number | undefined
  forms?: Pick<GalaxyForms, 'formOf' | 'modelOf'>
  rare?: Pick<RareFinder, 'part' | 'join' | 'refresh'>
}

export function hereUid(galaxies: readonly Galaxy[], camera: Camera, period: number, anchorOf: AnchorOf, point: Point2D): number | null {
  let best: number | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const g of galaxies) {
    if (g.established === false) {
      continue
    }
    galaxyWorldInto(g, camera, period, anchorOf, point)
    const sx = camera.worldToScreenX(point.x)
    const sy = camera.worldToScreenY(point.y)
    if (isOffScreen(sx, sy, camera.viewW, camera.freeH)) {
      continue
    }
    const distance = Math.hypot(sx - camera.viewW / 2, sy - camera.centreY)
    if (distance < bestDistance) {
      bestDistance = distance
      best = g.uid
    }
  }
  return best
}

export class GalaxyFinder {
  readonly panel: GalaxyList
  private readonly d: GalaxyFinderDeps
  private readonly point: Point2D = { x: 0, y: 0 }
  private nextAt = Number.NEGATIVE_INFINITY

  constructor(parent: HTMLElement, deps: GalaxyFinderDeps) {
    this.d = deps
    this.panel = new GalaxyList(parent, (uid) => {
      this.visit(uid)
    }, deps.rare?.part)
    deps.rare?.join(this.panel)
  }

  refresh(at: number, frame: FrameData | null): void {
    this.d.rare?.refresh(at, frame)
    if (!this.panel.isOpen) {
      return
    }
    const { forms } = this.d
    this.panel.paint((uid) => forms?.modelOf(uid) ?? null)
    if (at < this.nextAt) {
      return
    }
    this.nextAt = at + GALAXY_LIST_REFRESH_MS
    const { camera, galaxies, anchorOf } = this.d
    const selected = this.d.selectedUid()
    const marked = selected ?? (frame === null ? null : hereUid(galaxies.list, camera, frame.period, anchorOf, this.point))
    this.panel.update(galaxyRows(galaxies.list, marked, selected === null, this.d.recordStars, forms === undefined ? undefined : (g) => shownMorph(forms, g)))
  }

  visit(uid: number): void {
    this.d.selector.selectGalaxy(uid)
    this.d.cam.flyToSelection()
  }
}
