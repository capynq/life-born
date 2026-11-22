import type { Camera } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import { clampToFree } from '../render/edgeClamp'
import { edgeTargetOf } from '../render/pairs'
import type { Point } from '../render/planets'
import { EdgeMarker } from '../ui/edgeMarker'
import type { HudBoxes } from '../ui/hudBoxes'
import type { TipLayer } from '../ui/tooltip'
import type { FrameIntake } from './frameIntake'
import type { WorldLookup } from './worldLookup'

const PARENT_MARK_INSET_PX = 14
const PARENT_MARK_CLEAR_PAD_PX = 10

export interface ParentMarkerDeps {
  ui: HTMLElement
  tips: TipLayer
  camera: Camera
  lookup: WorldLookup
  intake: Pick<FrameIntake, 'drawn'>
  hudBoxes: Pick<HudBoxes, 'boxes'>
  onClick: () => void
  now: () => number
}

/* The chevron at the edge of the view that points up to the parent planet while a moon is in close-up and the planet is out of sight. */
export class ParentMarker {
  private readonly marker: EdgeMarker
  private readonly out: Point = { x: 0, y: 0 }
  private readonly d: ParentMarkerDeps

  constructor(deps: ParentMarkerDeps) {
    this.d = deps
    this.marker = new EdgeMarker(deps.ui, deps.tips, deps.onClick)
  }

  update(b: CloseBody | null, pinned: boolean, busy: boolean): void {
    const { intake, camera, lookup, hudBoxes } = this.d
    if (intake.drawn === null || b === null || b.planetIndex === null || b.moonIndex === null || !pinned || busy) {
      this.marker.hide()
      return
    }
    const out = this.out
    if (!lookup.focusWorld({ starId: b.starId, planetIndex: b.planetIndex, moonIndex: null }, intake.drawn.pick, intake.drawn.systemTime, out)) {
      this.marker.hide()
      return
    }
    const hit = edgeTargetOf(camera.worldToScreenX(out.x), camera.worldToScreenY(out.y), camera.viewW, camera.viewH, PARENT_MARK_INSET_PX)
    if (hit === null) {
      this.marker.hide()
      return
    }
    const free = clampToFree(hit.x, hit.y, { left: PARENT_MARK_INSET_PX, top: PARENT_MARK_INSET_PX, right: camera.viewW - PARENT_MARK_INSET_PX, bottom: camera.viewH - PARENT_MARK_INSET_PX }, hudBoxes.boxes(this.d.now()), PARENT_MARK_CLEAR_PAD_PX)
    if (free === null) {
      this.marker.hide()
      return
    }
    const name = lookup.systemAround(b.starId).planets[b.planetIndex].name
    this.marker.show(free.x, free.y, Math.atan2(hit.dy, hit.dx), name, `Up to ${name}`)
  }
}
