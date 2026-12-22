import { Sheet } from './lib'; import { mine, layerOf, today as T } from './sheets'; import { CASES } from './cases'; import type { V } from './civ'
const Z = [0.045, 0.07, 0.1, 0.15, 0.24, 0.45, 0.9, 2.2], s = new Sheet(60 + 4 * 414 + 10); s.say('A. ZOOMING IN ON ONE GALAXY', 12, 14, 4); const base = CASES.crowd()
for (let i = 0; i < Z.length; i++) { const o: V = { ...base, w: 267, h: 190, k: 2, zoom: Z[i] }, x = (i % 2) * 546, y = 60 + (i >> 1) * 414; s.put(mine(o, 'A'), x, y); s.say(['STEP 1', 'STEP 2', 'STEP 3', 'STEP 4', 'STEP 5', 'STEP 6', 'STEP 7', 'STEP 8'][i], x + 8, y + 8, 2) }
await s.save('zoom-a.png')
for (const d of ['A', 'B', 'C', 'today']) { const out: string[] = []; for (let z = 0.04; z < 3; z *= 1.16) { const f = (q: number): any => { const o: V = { ...base, w: 480, h: 300, k: 1, zoom: q }; return d === 'today' ? T(o) : mine(o, d) }, p = f(z).rgba, r = f(z * 1.01).rgba; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - r[i]) + Math.abs(p[i + 1] - r[i + 1]) + Math.abs(p[i + 2] - r[i + 2]) > 36) n++; out.push(z.toFixed(2) + ':' + n) } console.log(d, out.join(' ')) }
void layerOf
