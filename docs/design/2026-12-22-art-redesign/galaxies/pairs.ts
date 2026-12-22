import { load } from './base'; import { looksOf } from './look'; import { readdirSync } from 'node:fs'; import { nearImage } from './src/render/period'
const o: any[] = []
for (const n of readdirSync('rec').filter((x) => x.endsWith('.v8') && !x.startsWith('gif')).map((x) => x.slice(0, -3))) { const r = load(n), a = looksOf(r); for (const p of a) for (const q of a) if (p.mass > q.mass && q.mass > 350 && p.disc + q.disc > 1.2) { const d = Math.hypot(nearImage(q.cx, p.cx, r.period) - p.cx, nearImage(q.cy, p.cy, r.period) - p.cy) / (p.R + q.R); if (d < 1.3) o.push([d.toFixed(2), n, p.name, p.mass | 0, p.disc.toFixed(2), q.name, q.mass | 0, q.disc.toFixed(2), 'gas', p.gas.toFixed(2), q.gas.toFixed(2)]) } }
o.sort((x, y) => x[0] - y[0]); for (const l of o.slice(0, 16)) console.log(l.join(' '))
