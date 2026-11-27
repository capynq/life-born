import { ART_SCALE } from '../config'
import { systemViewAlpha, type Camera } from '../render/camera'
import { planetAnchorInto } from '../render/planetGeometry'
import { farZoomOf, starLodAlpha } from '../render/sceneMath'
import type { CivScene } from '../render/territory'
import { isPresent, type SlotReading } from '../systems/slots'
import type { FrameData } from '../worker/protocol'
import type { CivLayer } from './civLayer'
import type { TickContext } from './tickContext'

export interface CivSceneOpts {
  /* The civilisations view (V) is on. */
  view: boolean
  /* Reduced motion: a civil war's faction swap holds still. */
  still: boolean
  /* The slot reading (WorldLookup.slotAt): a ring or label goes only round a planet that is there now. */
  slotAt(frame: FrameData, hostIndex: number, slot: number): SlotReading
}

const anchor = { x: 0, y: 0 }

/* The zoom bands the civ layer draws by: `far` near 1 at map zoom (stars folded into galaxy glows), `system` near 1 at system view. */
export function civBands(camera: Camera, galaxies: TickContext['galaxiesImaged']): { far: number; system: number } {
  return { far: 1 - starLodAlpha(camera.zoom, farZoomOf(galaxies)), system: systemViewAlpha(camera.zoom * ART_SCALE) }
}

/* The tick's civ scene (DrawPhase.compose): the zoom bands as the scene draws them, map (stars folded into galaxy glows) and system view, the selected body, and where a world sits on screen at system zoom. */
export function civSceneOf(civs: Pick<CivLayer, 'scene'>, c: TickContext, camera: Camera, opts: CivSceneOpts): CivScene | undefined {
  if (c.frame === null || c.epoch !== 'cosmos') {
    return undefined
  }
  const { far, system } = civBands(camera, c.galaxiesImaged)
  const view = c.view
  const frame = c.frame
  const worldAt = (index: number, slot: number): { x: number; y: number } | null => {
    const reading = opts.slotAt(frame, index, slot)
    if (!isPresent(reading) || reading.planet === undefined || index >= view.count) {
      return null
    }
    planetAnchorInto(anchor, camera.worldToScreenX(view.x[index]), camera.worldToScreenY(view.y[index]), camera.zoom, reading.planet, c.systemTime)
    return { x: anchor.x, y: anchor.y }
  }
  return civs.scene({ view, camera, at: c.realTime, far, system, selected: c.index, civView: opts.view, still: opts.still, worldAt }) ?? undefined
}
