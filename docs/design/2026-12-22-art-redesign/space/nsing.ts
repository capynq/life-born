/* Redesign D2: the Singularity. Every colour the universe will have, wound round one point. */
import { Framebuffer } from './src/render/framebuffer'
import { bayer } from './src/render/dither'
import { C } from './src/render/palette'
import { hash32 } from './src/sim/rng'
import { glow, pick } from './nstar'
const U = 1 / 4294967296, TAU = 6.283185
const ARMS = [[C.deepTeal, C.teal, C.cyan, C.ice, C.white], [C.plum, C.violet, C.orchid, C.starWhiteBlue, C.white], [C.maroon, C.starDeepRed, C.starOrange, C.starYellow, C.white]]
/* hover 0..1 winds it tighter and brighter; press 0..1 draws it all into the point. */
export function newSingularity(fb: Framebuffer, cx: number, cy: number, t: number, hover: number, press: number, S = 1): void {
  const R = 46 * S * (1 - 0.72 * press), tilt = 0.5, ct = Math.cos(-0.42), st = Math.sin(-0.42), n = Math.ceil(R * 1.02)
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const X = x * ct + y * st, Y = (-x * st + y * ct) / tilt, r = Math.hypot(X, Y) / R
    if (r > 1 || r < 0.1) continue
    const a = Math.atan2(Y, X), wind = a * 3 / TAU + Math.log(r) * (1.5 + 0.5 * hover) + t * (0.12 + 0.2 * hover + press), f = wind - Math.floor(wind), arm = ((Math.floor(wind) % 3) + 3) % 3
    const g = hash32(Math.floor(r * 26), Math.floor(((a + TAU) / TAU) * 40 + t * 0.4)) * U
    const ridge = Math.exp(-(((f - 0.5) / (0.17 + 0.1 * r)) ** 2)), v = ridge * Math.pow(1 - r, 0.75) * (0.75 + 0.5 * g) * (1 + 0.45 * hover + 0.6 * press)
    if (v * 1.7 < bayer(x + cx, y + cy) + 0.06) continue
    const c = pick(ARMS[arm], v * 4.6 - 0.25, x + cx, y + cy); fb.set(cx + x, cy + y, c); fb.emit(cx + x, cy + y, c, 0.16 * v)
  }
  /* Light bent into a thin ring, passing in front and over the top. */
  const q = (9.5 - 3 * press) * S
  for (let k = 0; k < 90 * S; k++) { const a = (k / (90 * S)) * TAU, lit = 0.62 + 0.38 * Math.sin(a - t * 0.9); const x = Math.round(cx + Math.cos(a) * q), y = Math.round(cy + Math.sin(a) * q); if (lit > bayer(x, y)) { fb.set(x, y, lit > 0.85 ? C.white : lit > 0.55 ? C.ice : C.cyan); fb.emit(x, y, C.ice, 0.3 * lit) } }
  /* Sparks falling in. */
  for (let k = 0; k < 22; k++) { const p = (hash32(k, 5) * U + t * (0.07 + 0.1 * hover)) % 1, a = hash32(k, 9) * U * TAU + p * 3.4, r = R * (1.25 * (1 - p) + 0.12), X = Math.cos(a) * r, Y = Math.sin(a) * r * tilt; const x = Math.round(cx + X * ct - Y * st), y = Math.round(cy + X * st + Y * ct); fb.set(x, y, p > 0.7 ? C.white : p > 0.4 ? C.ice : C.steel) }
  const core = (4.2 + 0.5 * Math.sin(t * 2.1) + hover + 2 * press) * S, m = Math.ceil(core + 1)
  for (let y = -m; y <= m; y++) for (let x = -m; x <= m; x++) { const d = Math.hypot(x, y); if (d <= core) fb.set(cx + x, cy + y, d < core - 1.3 ? C.white : 0.6 > bayer(x + cx, y + cy) ? C.white : C.ice) }
  const len = Math.round((9 + 5 * hover + 26 * press + 1.5 * Math.sin(t * 2.1)) * S), ray = [C.white, C.starWhiteBlue, C.starBlue, C.steel]
  for (let k = 1; k <= len; k++) { const c = ray[Math.min(3, Math.floor((k / (len + 1)) * 4))], e = Math.round(core) + k; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(cx + a * e, cy + b * e, c) }
  glow(fb, cx, cy, 30 * S, C.starWhiteBlue, 1.1 + 0.6 * hover + press); glow(fb, cx, cy, 46 * S, C.violet, 0.5)
}
