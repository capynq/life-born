import { galaxy, panel, type V } from './civ'
import { Sheet } from './lib'
import { mapA } from './mapA'; import { mapB } from './mapB'; import { mapC } from './mapC'
const g = (rec: string, name: string, zoom: number, w = 480, h = 300, k = 3): V => { const q = galaxy(rec, name); return { rec, x: q.cx, y: q.cy, zoom, w, h, k } }
export const VIEWS: Record<string, V> = { end: g('end', 'Casaelran', 0.6), late: g('late', 'Queneith', 1.3), giant: g('late', 'Ashoarran', 1.1), five: g('on1', 'Feneika', 1.3), half: g('late', 'Queneith', 0.5), galaxy: g('end', 'Casaelran', 0.3) }
if (import.meta.main) for (const v of (process.argv[2] ?? 'end').split(',')) for (const d of (process.argv[3] ?? 'ABC')) { const o = VIEWS[v], m = d === '0' ? null : { A: mapA, B: mapB, C: mapC }[d]!(o), p = panel(o, m), s = new Sheet(p.h, p.w); s.put(p, 0, 0); await s.save(`out/${v}-${d}.png`) }
