import type { Family } from '../ships/family'
import { StationPen } from '../stations/stationPen'
import { PICTURES_KEPT, SUNS } from './mining.constants'

/* The pictures of depots and rigs (LB-143), cut once for a size and a side of the star, kept and used again. */

const TAU = 2 * Math.PI

/* What a plan draws from: the pen, and the way to the star. */
export interface Sheet {
  pen: StationPen
  lx: number
  ly: number
}

export interface Work {
  /* What it is, its age and all else its plan reads: a part of the picture's key. */
  kind: string
  family: Family
  state: number
  seed: number
  plan: (sheet: Sheet) => void
}

const kept = new Map<string, StationPen>()

export function forgetMiningPictures(): void {
  kept.clear()
}

/* The picture of `work` `w` wide with its star at bearing `light`. */
export function pictureOf(work: Work, w: number, light: number, night: boolean): StationPen {
  const wide = Math.max(1, Math.round(w))
  const sun = ((Math.round((light / TAU) * SUNS) % SUNS) + SUNS) % SUNS
  const f = work.family
  const key = `${work.kind}|${f.body}.${f.metal}.${f.hue}|${work.state}|${work.seed}|${wide}|${sun}|${night ? 1 : 0}`
  let pen = kept.get(key)
  if (pen === undefined) {
    const lx = Math.cos((sun * TAU) / SUNS)
    const ly = Math.sin((sun * TAU) / SUNS)
    pen = new StationPen(wide, f, work.state, work.seed, lx, ly, night, 0)
    work.plan({ pen, lx, ly })
    if (kept.size >= PICTURES_KEPT) {
      kept.delete(kept.keys().next().value as string)
    }
  } else {
    kept.delete(key)
  }
  kept.set(key, pen)
  return pen
}
