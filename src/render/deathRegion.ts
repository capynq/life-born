import type { SheetWindow } from './deathCells'
import { REGION_MOST, REGION_PAD, REGION_STEP, WIDE_BLOCK } from './deathDetail.constants'

/* What a sheet does to show a view: nothing, or let go of what lies outside `keep` and make `strips`, after which it holds `region`; with no `keep` it starts anew. */
export interface RegionStep {
  region: SheetWindow
  keep: SheetWindow | null
  strips: readonly SheetWindow[]
}

export function isEmpty(w: SheetWindow): boolean {
  return w.x1 < w.x0 || w.y1 < w.y0
}

function area(w: SheetWindow): number {
  return isEmpty(w) ? 0 : (w.x1 - w.x0 + 1) * (w.y1 - w.y0 + 1)
}

export function shared(a: SheetWindow, b: SheetWindow): SheetWindow {
  return { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }
}

function grown(w: SheetWindow, by: number): SheetWindow {
  return { x0: w.x0 - by, y0: w.y0 - by, x1: w.x1 + by, y1: w.y1 + by }
}

/* Out to whole blocks counted from the star, so parts made at different times meet without a seam. */
export function aligned(w: SheetWindow): SheetWindow {
  const out = (v: number): number => Math.floor(v / WIDE_BLOCK) * WIDE_BLOCK
  return { x0: out(w.x0), y0: out(w.y0), x1: out(w.x1) + WIDE_BLOCK - 1, y1: out(w.y1) + WIDE_BLOCK - 1 }
}

/* What of `region` lies round `keep`. */
function stripsRound(keep: SheetWindow, region: SheetWindow): SheetWindow[] {
  return [
    { ...region, y1: keep.y0 - 1 },
    { ...region, y0: keep.y1 + 1 },
    { ...keep, x0: region.x0, x1: keep.x0 - 1 },
    { ...keep, x0: keep.x1 + 1, x1: region.x1 },
  ].filter((w) => !isEmpty(w))
}

/* The next step for a view that `held` does not cover, all of it aligned; `whole` is all there is of the cloud. The view gets a little more on the sides it moves to, so a slow pan makes a narrow strip now and then. After a jump only what the view itself lacks is made, so no step ever makes more than the view. */
export function stepRegion(held: SheetWindow | null, view: SheetWindow, whole: SheetWindow): RegionStep {
  if (held === null || isEmpty(shared(held, view))) {
    return { region: view, keep: null, strips: [view] }
  }
  const keep = area(held) > REGION_MOST * area(view) ? shared(held, grown(view, REGION_PAD)) : held
  const region = shared(whole, {
    x0: view.x0 < keep.x0 ? view.x0 - REGION_PAD : keep.x0,
    y0: view.y0 < keep.y0 ? view.y0 - REGION_PAD : keep.y0,
    x1: view.x1 > keep.x1 ? view.x1 + REGION_PAD : keep.x1,
    y1: view.y1 > keep.y1 ? view.y1 + REGION_PAD : keep.y1,
  })
  if (area(region) - area(keep) <= REGION_STEP * area(view)) {
    return { region, keep, strips: stripsRound(keep, region) }
  }
  const inView = shared(held, view)
  return { region: view, keep: inView, strips: stripsRound(inView, view) }
}

export function covers(held: SheetWindow | null, view: SheetWindow): boolean {
  return held !== null && held.x0 <= view.x0 && held.y0 <= view.y0 && held.x1 >= view.x1 && held.y1 >= view.y1
}
