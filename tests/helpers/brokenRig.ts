import type { Screen } from '../../src/story/base/screen'
import { brokenOf, type Broken, type Fault } from '../../src/story/station/faults/faultPlan'
import type { Faults } from '../../src/story/station/faults/faults'
import { newStation } from '../../src/story/station/kept'
import { PLANS } from '../../src/story/station/plans/plans'
import type { StationPorts } from '../../src/story/station/stationScene'
import { Sheets } from '../../src/story/station/view/sheets'
import { onFoot, type OnFoot } from './stationRig'

export type DeadKind = 'watch' | 'relay'

export function seedWith(kind: DeadKind, fits: (b: Broken) => boolean): number {
  for (let n = 0; n < 4000; n++) {
    if (fits(brokenOf(PLANS[kind], n))) {
      return n
    }
  }
  throw new Error('none')
}

/* He on a dead station of which something is true, its sheets painted, and all that is wrong with it. */
export function onBroken(kind: DeadKind, fits: (b: Broken) => boolean, calm = false, more: Partial<StationPorts> = {}): { f: OnFoot; faults: Faults } {
  const sheets = new Sheets(PLANS[kind])
  for (const _ of sheets.make({ x: -0.8, y: -0.6 })) { /* All of it at once. */ }
  const f = onFoot({ ...newStation(0, kind), broken: { seed: seedWith(kind, fits), mended: [], used: [] } }, calm, { sheets, ...more })
  const { faults } = f.scene
  if (faults === null) {
    throw new Error('whole')
  }
  return { f, faults }
}

export const wrong = (f: Faults, is: Fault['is']): Fault => f.broken.faults.find((k) => k.is === is) as Fault

/* The picture about a place of the station, `r` cells each way: red, green and blue of each. */
export function cellsAbout(f: OnFoot, { x, y }: { x: number; y: number }, r: number): number[] {
  const s: Screen = f.paint()
  const at = f.scene.onPicture(x, y)
  const [cx, cy] = [Math.floor(at.x), Math.floor(at.y)]
  const out: number[] = []
  for (let j = Math.max(0, cy - r); j < Math.min(s.h, cy + r); j++) {
    for (let i = Math.max(0, cx - r); i < Math.min(s.w, cx + r); i++) {
      const o = (j * s.w + i) * 4
      out.push(s.px[o], s.px[o + 1], s.px[o + 2])
    }
  }
  return out
}

export const mean = (of: readonly number[]): number => of.reduce((n, v) => n + v, 0) / of.length
