import type { GalaxyTracker } from '../galaxies/tracker'
import { storedNow, type Camera, type Point2 } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { nearImage } from '../render/period'
import { zoomToRevealMoons } from '../render/moonReveal'
import { systemOfStar } from '../systems'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { GalaxyWatch } from './galaxies'
import type { Focus } from './focus'
import type { SelectionControl } from './selectionControl'
import type { ViewFit } from './viewFit'
import type { Positions, WorldLookup } from './worldLookup'

export interface FocusResolverDeps {
  seed: number
  camera: Camera
  client: Pick<SimClient, 'latest'>
  selection: SelectionView
  selector: SelectionControl
  galaxyWatch: GalaxyWatch
  galaxies: Pick<GalaxyTracker, 'find'>
  lookup: WorldLookup
  size: ViewFit
  anchorOf: (uid: number) => Point2 | undefined
  closeBody: () => CloseBody | null
}

/* Where a focus is in the world right now, how far to dive to see it, and which focus the camera is following. */
export class FocusResolver {
  private readonly d: FocusResolverDeps

  constructor(deps: FocusResolverDeps) {
    this.d = deps
  }

  private placeNow(x: number, y: number, scale: number): Point2 {
    const { client, camera } = this.d
    const latest = client.latest
    const nowScale = latest ? latest.scale : scale
    const sx = storedNow(x, scale, nowScale)
    const sy = storedNow(y, scale, nowScale)
    return latest && latest.period > 0 ? { x: nearImage(sx, camera.x, latest.period), y: nearImage(sy, camera.y, latest.period) } : { x: sx, y: sy }
  }

  resolve(f: Focus, view: Positions, systemTime: number, out: Point2): boolean {
    const { camera, client, lookup, galaxies } = this.d
    if (f.kind === 'body') {
      return lookup.focusWorld(f.body, view, systemTime, out)
    }
    if (f.kind === 'star') {
      const at = view.id === undefined ? -1 : indexOfId(view.id, view.count, f.id)
      if (at < 0) {
        return false
      }
      out.x = view.x[at]
      out.y = view.y[at]
      return true
    }
    if (f.kind === 'galaxy') {
      const galaxy = galaxies.find(f.uid)
      if (galaxy === undefined) {
        return false
      }
      const anchor = this.d.anchorOf(f.uid)
      const period = client.latest ? client.latest.period : 0
      out.x = anchor?.x ?? nearImage(galaxy.cx, camera.x, period)
      out.y = anchor?.y ?? nearImage(galaxy.cy, camera.y, period)
      return true
    }
    const place = this.placeNow(f.x, f.y, f.scale)
    out.x = place.x
    out.y = place.y
    return true
  }

  diveZoomOf(f: Focus): number {
    const { camera, galaxies, lookup, seed, size } = this.d
    if (f.kind === 'galaxy') {
      const galaxy = galaxies.find(f.uid)
      return galaxy === undefined ? camera.zoom : size.galaxyFitZoom(galaxy.radius)
    }
    if (f.kind === 'place') {
      return camera.systemViewZoom()
    }
    const starId = f.kind === 'star' ? f.id : f.body.starId
    const frameZoom = camera.systemFrameZoom(systemOfStar(seed, lookup.systemIdOfBody(starId)))
    if (f.kind === 'body' && f.body.moonIndex !== null && f.body.planetIndex !== null) {
      return Math.min(camera.maxZoom, Math.max(frameZoom, zoomToRevealMoons(lookup.systemAround(starId), f.body.planetIndex)))
    }
    return frameZoom
  }

  /* Two foci of one system: a star and its own planets and moons. */
  sameSystem(a: Focus | null, b: Focus): boolean {
    const star = (f: Focus): number | null => (f.kind === 'star' ? f.id : f.kind === 'body' ? f.body.starId : null)
    return a !== null && star(a) !== null && star(a) === star(b)
  }

  followed(): Focus | null {
    const { galaxyWatch, selection, selector, closeBody } = this.d
    if (galaxyWatch.sel !== null && galaxyWatch.sel.following) {
      return { kind: 'galaxy', uid: galaxyWatch.sel.uid }
    }
    if (!selection.following || selection.id === null) {
      return null
    }
    const body = selection.followsBody ? (closeBody() ?? selector.bodyOfSelection()) : null
    return body !== null ? { kind: 'body', body } : { kind: 'star', id: selection.id }
  }
}
