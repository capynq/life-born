import { CivLayer } from './src/app/civLayer'; import { build, get, type V } from './civ'; import { SceneRenderer } from './src/render/scene'; import { PALETTE_SIZE } from './src/render/palette'
import { nightOf } from './ink'
import { mapA } from './mapA'; import { mapB } from './mapB'; import { mapC } from './mapC'
const q = get('mv-000').list.find((g: any) => g.name === 'Casaelran'), N = 30, med = (a: number[]): string => a.sort((p, r) => p - r)[a.length >> 1].toFixed(2), M: any = { A: mapA, B: mapB, C: mapC }
nightOf(0.34)
const at = (k: number, zoom: number, dx = 0): V => ({ rec: 'mv-' + String(k).padStart(3, '0'), x: q.cx + dx, y: q.cy, zoom, w: 480, h: 300, k: 1, t: 7.3 })
for (const zoom of [0.42, 0.7, 1.3]) for (const how of ['move', 'pan']) for (const d of ['0', 'A', 'B', 'C']) {
  const layer = new CivLayer(), s = new SceneRenderer(480, 300, 1), blank = s.fb.pixels.slice(), draw: number[] = [], setup: number[] = []; let prev: Uint8Array | null = null; const diff: number[] = []; let lit = 0
  for (let rep = 0; rep < 2; rep++) for (let k = 0; k < N; k++) {
    const o = how === 'move' ? at(k, zoom) : at(0, zoom, (0.3 * k) / zoom), t0 = performance.now(), b = build(o, true, layer); layer.buildMs.length && setup.push(layer.buildMs[layer.buildMs.length - 1]); void t0
    s.fb.pixels.set(blank); s.fb.emissive.fill(0); const h = d === '0' ? null : M[d](o)
    const t = performance.now(); if (h) { h.under?.(s, b); h.over?.(s, b) } else { s.territory.fill(s.fb, b.scene!); s.territory.over(s.fb, b.scene!) } if (rep) draw.push(performance.now() - t)
    const p = Uint8Array.from(s.fb.pixels as any); if (rep && prev) { let best = 1e9; for (const sh of how === 'pan' ? [0, 1] : [0]) { let n = 0; for (let y = 0; y < 300; y++) for (let x = 0; x < 478; x++) { if (p[y * 480 + x] !== prev[y * 480 + x + sh]) n++ } best = Math.min(best, n) } diff.push(best); lit = 0; for (const c of p) if (c !== blank[0]) lit++ } prev = p }
  console.log(zoom, how, d, 'draw ms', med(draw), 'build ms', med(setup), 'px changed/frame', med(diff), 'of', lit)
}
