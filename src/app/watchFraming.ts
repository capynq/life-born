import type { Camera } from '../render/camera'
import { wrapDelta } from '../sim/period'
import { STAGE } from '../systems/civ/config'
import type { FrameData } from '../worker/protocol'
import type { CivBook, CivInfo } from './civBook'

/* Where the watch camera looks (LB-124 watch): the seat world while the civ holds one star; once it holds a few, its capital star at a zoom that shows them; once it holds many, its capital at a zoom for their whole galaxy. A galaxy's stars remix within tens of Myr, so a civ's stars never form a region: the zoom is chosen once per kind and the camera follows the capital (through the selection's follow), never the jittering extent. Pure reads of the civ book and the frame. */

export type FrameKind = 'world' | 'few' | 'many'

const MANY = 10

export interface StarsFrame {
  host: number
  sys: number
  zoom: number
}

const FIT = 0.42
const MIN_RADIUS = 6
const KEEP = 0.9

export function frameKindOf(info: CivInfo): FrameKind {
  if (info.stage !== STAGE.starfaring || info.lights < 2) {
    return 'world'
  }
  return info.lights >= MANY ? 'many' : 'few'
}

/* The capital star and a zoom that fits the civ's stars around it now (the nearest 90%, so one far colony does not shrink the view to nothing), between the box view and the system view. Null while the capital is not in the frame. */
export function starsFrameOf(book: CivBook, info: CivInfo, frame: FrameData, camera: Pick<Camera, 'viewW' | 'freeH' | 'minZoom' | 'period' | 'systemViewZoom'>): StarsFrame | null {
  const sys = book.capitalSysOf(info)
  const ci = book.indexOfSys.get(sys)
  if (ci === undefined || ci >= frame.count) {
    return null
  }
  const cx = frame.x[ci]
  const cy = frame.y[ci]
  const period = camera.period
  const dists: number[] = []
  for (let r = 0; r < book.count; r++) {
    if (book.civ[r] !== info.id || book.isMark(r)) {
      continue
    }
    const i = book.indexOfRow(r)
    if (i < 0 || i >= frame.count) {
      continue
    }
    const dx = period > 0 ? wrapDelta(frame.x[i] - cx, period) : frame.x[i] - cx
    const dy = period > 0 ? wrapDelta(frame.y[i] - cy, period) : frame.y[i] - cy
    dists.push(Math.hypot(dx, dy))
  }
  dists.sort((a, b) => a - b)
  const radius = Math.max(MIN_RADIUS, dists.length === 0 ? 0 : dists[Math.min(dists.length - 1, Math.floor((dists.length - 1) * KEEP))])
  const fit = (Math.min(camera.viewW, camera.freeH) * FIT) / radius
  return { host: frame.id[ci], sys, zoom: Math.max(camera.minZoom, Math.min(camera.systemViewZoom(), fit)) }
}
