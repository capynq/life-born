import { load, today, Sheet } from './base'
import { scene } from './comp'
import { PAINT } from './painters'
const [rec, xs, ys, out] = process.argv.slice(2); const r = load(rec), s = new Sheet(4 * 603, 1440)
const o = { w: 480, h: 200, k: 3, zoom: 480 / r.period, x: Number(xs), y: Number(ys) }
s.put(today(r, o), 0, 0); let y = 603; for (const d of ['A', 'B', 'C']) { s.put(scene(r, o, PAINT[d]), 0, y); y += 603 }
await s.save(out ?? 'tw.png')
