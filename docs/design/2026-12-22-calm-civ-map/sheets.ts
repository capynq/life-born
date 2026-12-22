import { CivLayer } from './src/app/civLayer'; import { build, get, painted, panel, type V } from './civ'; import { CASES } from './cases'; import { Sheet, W } from './lib'
import { mapA } from './mapA'; import { mapB } from './mapB'; import { mapC } from './mapC'
export const M: any = { A: mapA, B: mapB, C: mapC }
const layers = new Map<string, CivLayer>()
export function layerOf(o: V): CivLayer { let l = layers.get(o.rec); if (!l) { l = new CivLayer(); build({ ...o, zoom: 0.02, sel: undefined }, true, l); layers.set(o.rec, l) } return l }
export const view = (name: string, w: number, h: number, scale = 1, more: Partial<V> = {}): V => { const o = CASES[name](); return { ...o, w, h, k: 2, zoom: o.zoom * scale, ...more } }
/* Today's selection is a star: any star of the people chosen. */
const starOf = (o: V): number => { const bk = layerOf(o).book; for (let k = 0; k < bk.count; k++) if (bk.civ[k] === o.sel && !bk.isMark(k)) return bk.indexOfRow(k); return -1 }
export const today = (o: V): any => panel(o.sel === undefined ? o : { ...o, sel: starOf(o) }, null, 1, layerOf(o))
export const mine = (o: V, d: string, opt: any = {}): any => panel(o, M[d](o, opt), 0.6, layerOf(o))
export const onPaint = (o: V, d: string | null, opt: any = {}): any => painted(o, d ? M[d] : null, opt, 0.6, layerOf(o))
void get; void Sheet; void W
