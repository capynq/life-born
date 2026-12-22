import { Sheet } from './lib'
import { drawCloser, prepareCloser, resolveCloser } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closer/draw'
import { sampleCity } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closer/sample'
import { FAMILY_NAMES, VIEW_H, VIEW_W, type CloserCity } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closer/types'
export function cityPanel(city: CloserCity, k: number, night = 0) { const sc = prepareCloser(city); drawCloser(sc, city, 3.3); const o = new Uint8Array(VIEW_W * VIEW_H * 4); resolveCloser(sc, city, night, o); const w = VIEW_W * k, h = VIEW_H * k; const out = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = ((y / k | 0) * VIEW_W + (x / k | 0)) * 4; out.set(o.subarray(q, q + 4), (y * w + x) * 4) } return { rgba: out, w, h } }
if (import.meta.main) {
const s = new Sheet(5 * 2 * 132 + 40, 4 * 244)
s.say('TODAY: CITY VIEW, 5 STYLES X 8 AGES', 10, 10, 3)
for (let f = 0; f < 5; f++) for (let e = 0; e < 8; e++) s.put(cityPanel(sampleCity(f, e, 0), 1), (e % 4) * 244, 40 + (f * 2 + (e >> 2)) * 132)
await s.save('inv-city.png')
const r = new Sheet(6 * 132 + 40, 4 * 244)
r.say('TODAY: RUINS BY CAUSE, INDUSTRIAL AND KINGDOM', 10, 10, 3)
for (let c = 0; c < 11; c++) for (const [i, e] of [4, 2].entries()) r.put(cityPanel(sampleCity(0, e, 0, c === 0 ? {} : { cause: c, ruinAge: 1e6 }), 1), ((c) % 4) * 244, 40 + (i * 3 + (c >> 2)) * 132)
await r.save('inv-ruins.png')
}
