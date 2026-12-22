import { Sheet } from './lib'
import { shot } from './game'
import { NewStar } from './nclose'
import { look } from './b1'
import { newStar, newGiant, sizeOf, starStamp } from './nstar'
import { PALETTE_RGB } from './src/render/palette'
import { Framebuffer } from './src/render/framebuffer'
const s = new Sheet(900); let y = 0
const L: [number, number, number, boolean][] = [[2.5, 1.2e-6, 11, false], [6, 2e-6, 2, false], [10.5, 3.9e-6, 3, false], [20, 1.4e-4, 5, false], [60, 1.1e-5, 6, false], [9, 1e-7, 7, true]]
L.forEach(([m, om, id, g], i) => { s.put(shot([], { zoom: 9000, w: 88, h: 48, k: 6, clouds: false, after: (fb) => { if (g) newGiant(fb, 216, 150, 9, m, 0.95, 4, id); else newStar(fb, 212, 150, 5, m, 3, id); new NewStar().draw(fb, 232, 150, 9, look(m, om, id, g), 0.6, 3); new NewStar().draw(fb, 262, 150, 16, look(m, om, id, g), 0.6, 3) } }), (i % 2) * 540, Math.floor(i / 2) * 294)
  const fb = new Framebuffer(200, 200); fb.clear(0); const R = 60; new NewStar().draw(fb, 100, 100, R, look(m, om, id, g), 0.6, 3); const a = [0, 0, 0]; let n = 0; for (let yy = -50; yy <= 50; yy++) for (let x = -50; x <= 50; x++) if (Math.hypot(x, yy) < 50) { const c = fb.pixels[(100 + yy) * 200 + 100 + x] * 3; n++; for (let k = 0; k < 3; k++) a[k] += PALETTE_RGB[c + k] }
  if (!g) { const st = starStamp(m, sizeOf(m), id, 0, 0); const b = [0, 0, 0]; let q = 0; for (let k = 0; k < st.n; k++) if (Math.hypot(st.dx[k], st.dy[k]) <= st.r * 0.85) { q++; for (let e = 0; e < 3; e++) b[e] += PALETTE_RGB[st.c[k] * 3 + e] } console.log(m, 'stamp', b.map((v) => Math.round(v / q)), 'close', a.map((v) => Math.round(v / n))) } })
await s.save('t-1.png')
