import type { RGB } from '../../../base/math'
import { barIn } from '../../look/yard/clip'
import { DEPTH, type Draft } from '../kit/draft'
import { SOOT } from '../kit/dress.constants'
import { fin } from './rigging'
import { bell, drumOf, slot } from './vessels'

const FIN = { none: 0, swept: 1, forward: 2, stub: 3, sail: 4, disc: 5 } as const
type Pt = readonly [number, number]

/* The bells of her machine, by how many a people builds: the push goes through her middle. */
const PLACES: readonly (readonly (readonly [number, number])[])[] = [[[0, 1.25]], [[-0.5, 0.86], [0.5, 0.86]], [[-0.68, 0.62], [0.68, 0.62], [0, 0.9]]]

export interface Stern { x: number; y: number; r: number; at: number; long?: number; flat?: boolean }

/* Her engines: what they stand on, and their bells. */
export function stern(d: Draft, { x, y, r, at, long = 92, flat = false }: Stern): void {
  const { dress: { engines, second, dyes } } = d
  const places = PLACES[engines - 1]
  d.put(DEPTH.within + 2, at - 0.06, { x0: x - 60, y0: y - r, x1: x + 8, y1: y + r }, (p) => drumOf(p, { x0: x - 60, x1: x + 8, y, r0: r * 0.98, r1: r * 0.86 }, second, null, 17))
  for (const [dy, k] of places) {
    const [half, out] = [r * k * 0.62, long * (0.7 + k * 0.3)]
    const at0 = y + dy * r
    d.put(DEPTH.behind + 4, at, { x0: x - 4, y0: at0 - half, x1: x + out, y1: at0 + half }, (p) => {
      if (flat) {
        slot(p, { x0: x - 2, x1: x - 2 + out, y: at0, r: half * 0.8 }, SOOT, dyes.mid)
      } else {
        bell(p, { x0: x - 2, x1: x - 2 + out, y: at0, r0: half * 0.42, r1: half }, SOOT, dyes.mid)
      }
    })
    d.burns.push({ x: x + out + 4, y: at0, k: Math.max(0.35, half / 60) })
  }
  d.burns.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))
}

/* The outline of a fin of each kind, rooted from `x` to `x + root` at `y`; `up` is -1 for one that goes up. */
function outline(kind: number, x: number, y: number, root: number, span: number, up: 1 | -1): Pt[] {
  const s = span * up
  if (kind === FIN.swept) {
    return [[x, y], [x + root, y], [x + root * 1.25, y + s], [x + root * 0.82, y + s]]
  }
  if (kind === FIN.forward) {
    return [[x + root * 0.1, y], [x + root, y], [x + root * 0.42, y + s], [x + root * 0.02, y + s]]
  }
  if (kind === FIN.sail) {
    return [[x + root * 0.2, y], [x + root * 0.95, y], [x + root * 0.9, y + s * 0.6], [x + root * 0.7, y + s], [x + root * 0.42, y + s * 0.92], [x + root * 0.25, y + s * 0.5]]
  }
  if (kind === FIN.disc) {
    return Array.from({ length: 13 }, (_, k): Pt => [x + root * 0.5 - Math.cos((k / 12) * Math.PI) * root * 0.55, y + Math.sin((k / 12) * Math.PI) * s])
  }
  return [[x, y], [x + root, y], [x + root * 0.92, y + s * 0.62], [x + root * 0.3, y + s * 0.62]]
}

/* A pair of fins where the ship is as thick as `half` there: the upper one behind her back, the lower one before her. */
export function fins(d: Draft, at: { x: number; root: number; y: number; half: number; span: number; when: number }, ink: readonly RGB[] = d.dress.second): void {
  const { dress: { fin: kind, dyes } } = d
  if (kind === FIN.none) {
    return
  }
  const { x, root, y, half, span, when } = at
  for (const up of [-1, 1] as const) {
    const from = y + up * half * 0.8
    const pts = outline(kind, x, from, root, span + half * 0.2, up)
    const [xs, ys] = [pts.map((q) => q[0]), pts.map((q) => q[1])]
    d.put(up === -1 ? DEPTH.behind + 6 : DEPTH.on, when, { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, (p) => {
      fin(p, pts, ink, dyes.mid, from + up * (span + half * 0.2) * (kind === FIN.stub ? 0.44 : 0.74))
    }, true)
  }
}

/* A needle at her nose, that feels ahead. */
export function feeler(d: Draft, x0: number, x1: number, y: number, at: number): void {
  const { dress: { bone, dyes } } = d
  d.put(DEPTH.within, at, { x0, y0: y - 6, x1, y1: y + 6 }, (p) => {
    barIn(p, x0, y, x1, y, 3, bone[3])
    barIn(p, x0 + 14, y - 5, x0 + 14, y + 5, 3, dyes.mid)
  })
}
