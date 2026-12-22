import { load, today, Sheet } from './base'
import { looksOf } from './look'
import { scene } from './comp'
import { PAINT } from './painters'
import { CAST } from './cast'
const s = new Sheet(8 * 200, 8 * 200)
CAST.forEach(([rec, name], j) => { const r = load(rec), L = looksOf(r).find((l) => l.name === name)!; const o = { w: 33, h: 33, k: 6, x: L.cx, y: L.cy }
  ;[480 / r.period, 24 / L.R].forEach((zoom, i) => { s.put(today(r, { ...o, zoom, ...(i ? { w: 66, h: 66, k: 3 } : {}) }), i * 800, j * 200); ['A', 'B', 'C'].forEach((d, k) => s.put(scene(r, { ...o, zoom, ...(i ? { w: 66, h: 66, k: 3 } : {}) }, PAINT[d]), i * 800 + (k + 1) * 200, j * 200)) }); s.say(name, 4, j * 200 + 4, 2) })
await s.save('tf.png')
