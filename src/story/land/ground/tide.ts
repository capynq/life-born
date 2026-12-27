import type { Field } from '../../../render/closer/land/field'
import { M, WATERS } from '../../../render/closer/mats.constants'
import { HEAT } from '../land.constants'
import type { Ground } from './ground'
import { FORE, SHELVES, WADE, WET } from './ground.constants'
import type { WideLand } from './wideLand'

const FAR = 999
const DOWN = 1.33
const ASLANT = 1.67

/* How far each cell lies from the shoreline, on land and in water alike: once down and once up over the field. */
export function shoreDistances(mat: Uint8Array, w: number): Float32Array {
  const d = new Float32Array(mat.length).fill(FAR)
  edges(d, mat, w)
  for (let o = 0; o < d.length; o++) {
    d[o] = nearer(d, o, w, 1)
  }
  for (let o = d.length - 1; o >= 0; o--) {
    d[o] = nearer(d, o, w, -1)
  }
  return d
}

function edges(d: Float32Array, mat: Uint8Array, w: number): void {
  const wet = Uint8Array.from(mat, (m) => (WATERS.has(m) ? 1 : 0))
  for (let o = 1; o < d.length; o++) {
    if (o % w !== 0 && wet[o] !== wet[o - 1]) {
      d[o] = d[o - 1] = 0.5
    }
    if (o >= w && wet[o] !== wet[o - w]) {
      d[o] = Math.min(d[o], 0.6)
      d[o - w] = Math.min(d[o - w], 0.6)
    }
  }
}

function nearer(d: Float32Array, o: number, w: number, way: 1 | -1): number {
  const x = o % w
  const back = o - way * w
  let v = d[o]
  if (way > 0 ? x > 0 : x < w - 1) {
    v = Math.min(v, d[o - way] + 1)
  }
  if (back >= 0 && back < d.length) {
    v = Math.min(v, d[back] + DOWN, x > 0 ? d[back - 1] + ASLANT : FAR, x < w - 1 ? d[back + 1] + ASLANT : FAR)
  }
  return v
}

/* What is read of a field for that. */
type Floored = Pick<Field, 'w' | 'matTop'> & { frame: Pick<Field['frame'], 'ox' | 'oy'> }

/* The floor falls away slowly: a wide pale shelf, a bluer one, the deep, each edge ragged. Gives how deep one stands at each cell. */
export function layShelves(f: Floored, land: WideLand, far: Float32Array, molten: boolean): Uint8Array {
  const wet = new Uint8Array(far.length)
  const { noise } = land
  for (let o = 0; o < far.length; o++) {
    if (!WATERS.has(f.matTop[o])) {
      continue
    }
    const i = o % f.w
    const x = i - f.frame.ox
    const y = ((o - i) / f.w - f.frame.oy) / FORE
    const u = land.grain.x(x, y)
    const v = land.grain.y(x, y)
    const d = far[o] * (0.7 + 0.9 * noise.fbm(u / 40 + 3, v / 40)) + (noise.at(u / 3, v / 3) - 0.5) * 3
    wet[o] = molten || d >= WADE.knee ? WET.deep : d < WADE.shallow ? WET.shallow : WET.knee
    f.matTop[o] = d < SHELVES.shallow ? M.shallow : d < SHELVES.near ? M.river : d < SHELVES.sea ? M.sea : M.deep
  }
  return wet
}

/* The ground with its sea drawn back by the heat: what the water has left is dry for feet, boats and picture alike, and only ever dries further. The same ground while nothing has changed; the new one keeps the map of its water, as a river may still be running into it. */
export function drawnBack(g: Ground, heat: number): Ground {
  g.heat = heat
  const ebb = g.molten ? 0 : Math.round(heat * HEAT.ebb * 2)
  if (ebb <= (g.ebb ?? 0)) {
    return g
  }
  const sea = g.sea ?? g.wet.slice()
  for (let u = 0; u < sea.length; u++) {
    if (sea[u] !== 0 && g.shore[u] < ebb) {
      g.wet[u] = 0
    }
  }
  return { ...g, sea, ebb }
}
