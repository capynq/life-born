/* What direction A costs close up once its geometry is kept per radius, as CloseStar keeps its own. */
import { Framebuffer } from '/Users/capynq/github/life-born/src/render/framebuffer'
import { bayer } from '/Users/capynq/github/life-born/src/render/dither'
import { drawDarkSphere } from '/Users/capynq/github/life-born/src/render/swarmDisc'
import { CloseStar } from '/Users/capynq/github/life-born/src/render/closeStar'
import { starSurfaceLook } from '/Users/capynq/github/life-born/src/render/closeStarLook'
import { FINE, innerRamp, outerRamp, hotInk } from './swarm'
const LW = 512, LH = 256
function table(R: number) {
  const n = 2 * R + 1, near = new Float32Array(n * n).fill(-1), far = new Float32Array(n * n), nr = new Int32Array(n * n), fr = new Int32Array(n * n)
  const ct = Math.cos(0.5), st = Math.sin(0.5), cr = Math.cos(0.22), sr = Math.sin(0.22)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const px = (i - R + 0.5) / R, py = (j - R + 0.5) / R, d = px * px + py * py
    if (d >= 1) continue
    const rx = px * cr + py * sr, ry = -px * sr + py * cr
    for (const s of [1, -1]) {
      const z = s * Math.sqrt(1 - d), Y = ry * ct - z * st, Z = ry * st + z * ct
      const lon = (Math.atan2(Z, rx) / (2 * Math.PI) + 1) * LW, row = Math.min(LH - 1, Math.floor((Math.asin(Math.max(-1, Math.min(1, Y))) / Math.PI + 0.5) * LH)) * LW
      if (s > 0) { near[j * n + i] = lon; nr[j * n + i] = row } else { far[j * n + i] = lon; fr[j * n + i] = row }
    }
  }
  return { n, near, far, nr, fr }
}
function draw(fb: Framebuffer, cx: number, cy: number, R: number, t: ReturnType<typeof table>, share: number, spin: number): void {
  const out = outerRamp(5), inn = innerRamp(0.58), hot = hotInk(0.58), seam = 1.5 / R, N = FINE.cells.length
  const lv = new Float32Array(N), built = new Uint8Array(N)
  for (let k = 0; k < N; k++) { lv[k] = 0.3 + 0.5 * ((k * 37) % 17) / 17; built[k] = Math.abs(FINE.cells[k][1]) < share ? 1 : 0 }
  const shift = LW - ((spin / 6.2831853) * LW) % LW
  const { n, near, far, nr, fr } = t
  const pick = (r: readonly number[], v: number, x: number, y: number): number => { const c = Math.max(0, Math.min(0.9999, v)) * 4, i = c | 0; return c - i > bayer(x, y) ? r[i + 1] : r[i] }
  for (let j = 0; j < n; j++) { const y = cy - R + j; if (y < 0 || y >= fb.height) continue
    for (let i = 0; i < n; i++) { const o = j * n + i; if (near[o] < 0) continue
      const x = cx - R + i; if (x < 0 || x >= fb.width) continue
      const q = nr[o] + ((near[o] + shift) & 511), id = FINE.id[q], e = FINE.edge[q]
      if (built[id] && e >= seam) { let v = lv[id]; const b = e * R; if (b < 5) v += 0.14; else if (b < 6.2) v -= 0.2; fb.pixels[y * fb.width + x] = e < seam * 1.9 ? inn[1] : pick(out, v, x, y); continue }
      if (built[id]) { fb.pixels[y * fb.width + x] = hot; fb.emit(x, y, hot, 0.4); continue }
      const f = fr[o] + ((far[o] + shift) & 511)
      if (built[FINE.id[f]]) { const ink = pick(inn, FINE.edge[f] < seam ? 0.2 : 0.7, x, y); fb.pixels[y * fb.width + x] = ink; fb.emit(x, y, ink, 0.1) }
    } }
}
const fb = new Framebuffer(480, 300)
const run = (f: (i: number) => void, n = 200): string => { for (let i = 0; i < n; i++) f(i); const t = performance.now(); for (let i = 0; i < n; i++) f(i); return ((performance.now() - t) / n).toFixed(2) }
const star = new CloseStar(), look = starSurfaceLook({ id: 5, mass: 14, giant: false, omega: 3e-6 })
for (const R of [26, 122, 240]) { const b0 = performance.now(); const t = table(R); const b = performance.now() - b0
  console.log('R', R, 'table once', b.toFixed(1), 'plates 40%', run((i) => draw(fb, 240, 150, R, t, 0.4, i * 0.01)), '100%', run((i) => draw(fb, 240, 150, R, t, 1, i * 0.01)), 'dark sphere', run((i) => drawDarkSphere(fb, 240, 150, R, { swarm: 1, seed: 7, spin: i })), 'star disc', run((i) => star.draw(fb, 240, 150, R, look, i * 0.01))) }
