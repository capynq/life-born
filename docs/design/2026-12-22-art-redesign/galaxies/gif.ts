import { load, Sheet } from './base'
import { looksOf, sm } from './look'
import { scene } from './comp'
import { PAINT } from './painters'
import { readdirSync, mkdirSync, rmSync } from 'node:fs'
const d = process.argv[2], FPS = 15, SPEED = 2, N = 12 * FPS, W = 240, H = 180
const recs = readdirSync('rec').filter((x) => x.startsWith('gif-')).map((x) => x.slice(0, -3)).sort((a, b) => Number(a.split('-').pop()) - Number(b.split('-').pop()))
const T0 = Number(recs[0].split('-').pop()), dir = `tmp/gif${d}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
const name = process.argv[3] ?? 'Venuomne', first = looksOf(load(recs[0])).find((l) => l.name === name)!, seed = first.seed
const ease = new Map<number, { om: number; feed: number; turn: number }>()
for (let f = 0; f < N; f++) {
  const s = f / FPS, T = s * SPEED, i = Math.min(recs.length - 2, Math.floor(T / (48 / 180))), a = load(recs[i]), b = load(recs[i + 1]), ta = Number(recs[i].split('-').pop()) - T0, tb = Number(recs[i + 1].split('-').pop()) - T0, u = Math.min(1, Math.max(0, (T - ta) / (tb - ta)))
  const at = new Map<number, number>(); for (let k = 0; k < b.count; k++) at.set(b.id[k], k)
  const x = Float64Array.from(a.x), y = Float64Array.from(a.y); for (let k = 0; k < a.count; k++) { const j = at.get(a.id[k]); if (j !== undefined && Math.abs(b.x[j] - x[k]) < 200 && Math.abs(b.y[j] - y[k]) < 200) { x[k] += (b.x[j] - x[k]) * u; y[k] += (b.y[j] - y[k]) * u } }
  const r = { ...a, x, y }, all = looksOf(r), L = all.find((l) => l.seed === seed)!
  /* the turn adds up step by step, so a new reading of the spin changes its speed and never its place */
  for (const l of all) { const e = ease.get(l.seed) ?? { om: l.omega, feed: l.feed, turn: 0 }, dt = f ? SPEED / FPS : 0; e.om += (l.omega - e.om) * (1 - Math.exp(-dt / 10)); e.feed += (l.feed - e.feed) * (1 - Math.exp(-dt / 1.5)); e.turn += e.om * dt; ease.set(l.seed, e); l.omega = T > 0 ? e.turn / T : 0; l.feed = e.feed }
  /* far 1 s, in over 4 s to a third of the screen, turn 2.5 s, on to the stars, back out */
  const far = Math.log(480 / a.period), mid = Math.log(50 / first.R), near = Math.log(150 / first.R)
  const z = far + (mid - far) * sm(1, 4.6, s) + (near - mid) * sm(6.8, 8.6, s) + (far - near) * sm(9.4, 11.8, s)
  const out = new Sheet(H * 3, W * 3); out.put(scene(r, { w: W, h: H, k: 3, zoom: Math.exp(z), x: L.cx, y: L.cy, t: T }, PAINT[d]), 0, 0); await out.save(`${dir}/${String(f).padStart(3, '0')}.png`)
}
