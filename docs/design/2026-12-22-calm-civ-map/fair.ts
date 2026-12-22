import { CivLayer } from './src/app/civLayer'; import { build, get, type V } from './civ'; import { SceneRenderer } from './src/render/scene'
import { inks, nightOf } from './ink'; import { heldOf, lanesOf, lights, tails, threads, topMarks, trunks } from './dirs'; import { mapB } from './mapB'; import { mapC } from './mapC'; import { mapA, reachA } from './mapA'; import { Ground, step } from './fast'
void mapA
let T0 = false
const q0 = get('mv-000').list.find((g: any) => g.name === 'Casaelran'), N = 30, med = (a: number[]): number => a.sort((p, r) => p - r)[a.length >> 1], T = nightOf(0.34)
const at = (k: number, zoom: number, dx = 0): V => ({ rec: 'mv-' + String(k).padStart(3, '0'), x: q0.cx + 170 + dx, y: q0.cy + 35, zoom, w: 480, h: 300, k: 1, t: 7.3 + (T0 ? k * 0.067 : 0) })
for (const zoom of [0.42, 0.7, 1.3]) for (const how of ['stars', 'pan', 'zoom']) {
  const row: string[] = []
  for (const d of ['today', 'A q1', 'A beat', 'C']) {
    T0 = d === 'today'; const layer = new CivLayer(), s = new SceneRenderer(480, 300, 1), P = s.fb.pixels as unknown as Uint8Array, blank = P.slice(), mask = new Uint8Array(P.length), g = new Ground(480, 300), ms: number[] = [], diff: number[] = []; let prev: Uint8Array | null = null
    for (let rep = 0; rep < 3; rep++) for (let k = 0; k < N; k++) {
      const o = how === 'stars' ? at(k, zoom) : how === 'pan' ? at(0, zoom, (0.3 * k) / zoom) : at(0, zoom * 1.01 ** k), b = build(o, true, layer), cx = o.w / 2 - b.cam.x * b.cam.zoom, cy = o.h / 2 - b.cam.y * b.cam.zoom
      if (d === 'today' && rep === 2) { const r = get(o.rec); s.draw(b.v, b.cam, { epoch: 'cosmos', time: r.time, realTime: 7.3 + k / 60, simTime: r.time, systemTime: 40, showDarkMatter: false, galaxies: b.gs, halos: r.halos, civ: b.scene } as never); ms.push(s.civMs) }
      P.set(blank); s.fb.emissive.fill(0); const t = performance.now()
      if (d === 'today') { s.territory.fill(s.fb, b.scene!); s.territory.over(s.fb, b.scene!) }
      else if (d[0] === 'A') { const held = heldOf(b, o); if (d !== 'A beat' || k % 4 === 0 || how === 'zoom') g.settle(held, reachA(o.zoom), cx, cy); g.paint(P, cx, cy); const L = lanesOf(b, o), TT = trunks(L, 10); threads(s.fb, L, (l) => inks(l.hue, l.tone).shade, (l) => (TT.has(l) ? 4 : 0)); lights(s.fb, L, 7.3, tails); step(s.fb, held, T, mask); topMarks(s.fb, b, o, held, -1) }
      else { const h = (d === 'B' ? mapB : mapC)(o); h.under?.(s, b); h.over?.(s, b) }
      if (rep === 2 && d !== 'today') ms.push(performance.now() - t)
      const p = P.slice(); if (rep === 2 && prev && k > 0) { let best = 1e9; for (const sh of how === 'pan' ? [0, 1] : [0]) { let n = 0; for (let y = 0; y < 300; y++) for (let x = 0; x < 478; x++) if (p[y * 480 + x] !== prev[y * 480 + x + sh]) n++; best = Math.min(best, n) } diff.push(best) } prev = p
    }
    const mean = diff.reduce((x, y) => x + y, 0) / diff.length; row.push(`${d}: ${med(ms).toFixed(2)} ms (max ${ms[ms.length - 1].toFixed(1)}), ${mean.toFixed(0)} px`)
  }
  console.log(zoom, how, '|', row.join(' | '))
}
