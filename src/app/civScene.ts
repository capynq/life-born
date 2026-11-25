import { ART_SCALE } from '../config'
import { systemViewAlpha, type Camera } from '../render/camera'
import { farZoomOf, starLodAlpha } from '../render/sceneMath'
import type { CivScene } from '../render/territory'
import type { CivLayer } from './civLayer'
import type { TickContext } from './tickContext'

/* The tick's civ scene (DrawPhase.compose): the zoom bands as the scene draws them, map (stars folded into galaxy glows) and system view, and the selected body. */
export function civSceneOf(civs: Pick<CivLayer, 'scene'>, c: TickContext, camera: Camera): CivScene | undefined {
  if (c.frame === null || c.epoch !== 'cosmos') {
    return undefined
  }
  const far = 1 - starLodAlpha(camera.zoom, farZoomOf(c.galaxiesImaged))
  const system = systemViewAlpha(camera.zoom * ART_SCALE)
  return civs.scene({ view: c.view, camera, at: c.realTime, far, system, selected: c.index }) ?? undefined
}
