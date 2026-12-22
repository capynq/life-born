import { galaxy, get, type V } from './civ'
const g = (rec: string, name: string, zoom: number, dx = 0, dy = 0): V => { const q = galaxy(rec, name); return { rec, x: q.cx + dx, y: q.cy + dy, zoom, w: 480, h: 300, k: 3 } }
const warG = (): string => { const r = get('war3'); let civ = -1; for (let o = 0; o < r.civRows.length; o += 26) if (r.civRows[o + 13] === 11) civ = r.civRows[o]; const hosts = new Set<number>(); for (let q = 0; q < r.civLights.length; q += 16) if (r.civLights[q + 2] === civ && r.civLights[q + 6] >= 0) hosts.add(r.civLights[q + 1]); let best = '', bn = 0; for (const x of r.list) { let n = 0; for (const m of x.members) if (hosts.has(m)) n++; if (n > bn) { bn = n; best = x.name } } console.log('war civ', civ, 'galaxy', best, bn); return best }
export const CASES: Record<string, () => V> = {
  crowd: () => g('end', 'Casaelran', 0.42, 170, 35), crowd2: () => g('late', 'Queneith', 0.7), half: () => g('late', 'Queneith', 1.3), few: () => g('late', 'Queneith', 5, 18, 14), neb: () => g('late', 'Queneith', 6, 0, -7), giant: () => g('late', 'Ashoarran', 1.0), five: () => g('on1', 'Feneika', 1.3), four: () => g('res', 'Mireion', 0.8),
  war: () => g('war3', warG(), 0.9), early: () => { const q = galaxy('two', 'Naheisix'); return g('two', q.name, 0.9) }, far: () => { const r = get('end'), q = galaxy('end', 'Feneika'); const z = 480 / r.period * 3; return { rec: 'end', x: q.cx + 800 - 33 / z, y: q.cy - 5000 + 80 / z, zoom: 480 / r.period * 3, w: 480, h: 300, k: 3 } },
  mid: () => g('end', 'Casaelran', 0.13, -60, 20), wide: () => g('end', 'Casaelran', 0.06),
}
