import { draw, galaxy, type V } from './civ'
import { Sheet } from './lib'
const V0: Record<string, V> = {}
const g = (rec: string, name: string, zoom: number, w = 480, h = 300, k = 3): V => { const q = galaxy(rec, name); return { rec, x: q.cx, y: q.cy, zoom, w, h, k } }
const list: [string, V, boolean][] = [['late-b', g('late', 'Queneith', 1.3), true], ['late-a', g('late', 'Queneith', 1.3), false], ['end-b', g('end', 'Casaelran', 0.5), true], ['end-a', g('end', 'Casaelran', 0.5), false]]
for (const [n, v, c] of list) { const p = draw(v, c); console.log(n, 'far', p.b.far.toFixed(2), 'sys', p.b.system.toFixed(2), 'inview', p.b.layer.map.inView.size, 'stamps', p.b.scene?.stamps.n, 'routes', p.b.scene!.lines.length / 7); const s = new Sheet(p.h, p.w); s.put(p, 0, 0); await s.save(`out/${n}.png`) }
