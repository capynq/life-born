import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer, CLOUD_FACTOR } from './src/render/cloudLayer'
import { C } from './src/render/palette'
import { bayer } from './src/render/dither'
import { h01, mix, sm, type Look } from './look'
import { ballLight, discField, geoOf, vnoise, type F, type Geo } from './field'
export interface Place { cx: number; cy: number; Rpx: number; turn: number; alpha: number }
/* Old light from deep red to gold, new light from navy to pale blue; dust sinks both to maroon. */
const OLD_YOUNGU = [C.abyss, C.maroon, C.rust, C.ochre, C.desert, C.starYellow, C.starPale]
const OLD_LATE = [C.abyss, C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale]
const BLUE = [C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue]
/* A narrow dither: flat steps with a thin mixed seam, so shapes keep an edge. */
export function step(v: number, x: number, y: number, seam = 0.42): number { const i = Math.floor(v), f = v - i, t = (f - (1 - seam)) / seam; return t > bayer(x, y) ? i + 1 : i }
/* a small mark is opened a little, so its arms still read; and a disc opens again as its real stars arrive, because they lie nearly face-on */
export const qAt = (L: Look, R: number): number => mix(mix(Math.max(0.58, L.q), L.q, sm(12, 34, R)), Math.max(0.88, L.q), sm(48, 95, R))
const geos = new WeakMap<Look, Geo>()
export const geo = (L: Look): Geo => { let g = geos.get(L); if (!g) geos.set(L, g = geoOf(L)); return g }
export function paintA(fb: Framebuffer, cl: CloudLayer | null, L: Look, p: Place): void {
  const g = geo(L), W = fb.width, H = fb.height, R = p.Rpx, ca = Math.cos(L.pa), sa = Math.sin(L.pa), q = L.disc > 0.35 ? qAt(L, R) : 1, qb = L.disc > 0.35 ? mix(q, 1, 0.55) : L.q
  const ct = Math.cos(-p.turn), st = Math.sin(-p.turn), fine = sm(10, 40, R), near = h01(L.seed, 15) < 0.5 ? 1 : -1
  const ss = R < 14 ? 4 : R < 34 ? 3 : 2, gr = (1 - L.disc * 0.8) * (1 - L.clump) * sm(8, 24, R), f: F = { old: 0, young: 0, dust: 0, knot: 0, pink: false }
  const old = L.gold > 0.5 ? OLD_LATE : OLD_YOUNGU, ext = R * 1.12, x0 = Math.max(0, Math.floor(p.cx - ext)), x1 = Math.min(W - 1, Math.ceil(p.cx + ext)), y0 = Math.max(0, Math.floor(p.cy - ext)), y1 = Math.min(H - 1, Math.ceil(p.cy + ext))
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    let o = 0, n = 0, d = 0, k = 0, pk = 0, bl = 0
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const dx = (x + (i + 0.5) / ss - p.cx) / R, dy = (y + (j + 0.5) / ss - p.cy) / R
      const u = dx * ca + dy * sa, v = -dx * sa + dy * ca, a0 = u, b0 = v / q
      discField(g, a0 * ct - b0 * st, a0 * st + b0 * ct, fine, f)
      const b = ballLight(L, u, v / qb), front = v * near > 0
      /* the near half of a tilted disc lies in front of the bulge and its dust crosses it; the far half shines through */
      const tilt = 1 - q; let dust = f.dust * (front ? 1 + tilt : 1 - 0.75 * tilt)
      if (tilt > 0.45 && L.disc > 0.35) { const rr = Math.hypot(a0, b0); if (front) dust = Math.max(dust, (0.25 + 0.75 * sm(0.03, 0.2, L.gas)) * tilt * Math.exp(-(((rr - 0.27) / 0.055) ** 2)) * 1.2) }
      const keep = 1 - Math.min(0.88, dust)
      o += (f.old * keep + b * (front ? keep : 1)); bl += b; n += f.young * keep; d += dust * (f.old + f.young + b * 0.6); if (f.knot > 0.25) { k += f.knot; pk += f.pink ? f.knot : 0 }
    }
    const s2 = ss * ss; o /= s2; n /= s2; d /= s2; k /= s2; pk /= s2; bl /= s2
    const al = p.alpha, cut = (1 - al) * 0.22
    if (gr > 0) { const e = Math.hypot(x + 0.5 - p.cx, y + 0.5 - p.cy) / R; o *= 1 + gr * sm(0.05, 0.4, e) * (2.2 * h01(L.seed + Math.floor(x - p.cx) * 7919, Math.floor(y - p.cy) + 5000) ** 2 - 0.75) }
    let c = -1
    const lo = Math.pow(Math.min(1.25, o), 0.62) * al - cut, ln = Math.pow(Math.min(1.2, n), 0.62) * al - cut * 0.8
    if (k * al > 0.42 && R > 9) c = pk > k * 0.5 ? (k > 0.72 ? C.orchid : C.violet) : k > 0.72 ? C.starWhiteBlue : C.starBlue
    else if (lo * 1.12 >= ln) { const i = step(lo * 6.1, x, y, lo * 6.1 < 1 && R > 26 ? 0.8 : 0.42); if (i >= 1) c = old[Math.min(old.length - 1, i)] }
    else { const lv = ln * 7.9 - 0.75 * (1 - sm(1.2, 3.2, ln * 7.9)), i = step(lv, x, y, lv < 2.2 ? 1 : 0.42); if (i >= 1) c = BLUE[Math.min(BLUE.length - 1, i)] }
    if (c >= 0 && k < 0.42 && bl < 0.5 + 0.4 * sm(0.1, 0.2, L.gas) && d * al > 0.035 + 0.1 * bayer(x + 1, y + 2)) c = o > n ? (lo > 0.5 ? C.rust : C.maroon) : d > 0.12 ? C.maroon : C.plum
    if (c >= 0) fb.pixels[y * W + x] = c
  }
  if (cl) hazeA(cl, L, p, 1)
  if (L.feed > 0.05) core(fb, L, p)
}
export function hazeA(cl: CloudLayer, L: Look, p: Place, k: number): void {
  const F = CLOUD_FACTOR, blue = L.disc * sm(0.03, 0.2, L.gas) * 0.7 + L.clump * 0.8
  cl.depositBlob(p.cx / F, p.cy / F, (0.2 * p.Rpx + 2) / F, 1, 0.7, 0.4, 0.55 * k * p.alpha)
  cl.depositBlob(p.cx / F, p.cy / F, (0.5 * p.Rpx + 3) / F, mix(0.9, 0.35, blue), mix(0.5, 0.55, blue), mix(0.35, 1, blue), 0.22 * k * p.alpha)
}
/* A feeding hole lights the middle: a white point, four short rays, and a jet each way when it runs. */
export function core(fb: Framebuffer, L: Look, p: Place): void {
  const x = Math.round(p.cx - 0.5), y = Math.round(p.cy - 0.5), s = sm(0.03, 0.8, L.feed), n = p.Rpx < 18 ? 1 + Math.round(s) : Math.round((1 + 3 * s) * 1.6)
  const ax = L.pa + Math.PI / 2 + 0.3, jl = p.Rpx * 0.85
  if (L.jet && p.Rpx > 9) for (const g of [1, -1]) for (let j = 1; j < jl; j += 0.5) { const t = j / jl, w = Math.max(0, t - 0.35) * p.Rpx * 0.12, k = 0.75 + 0.5 * Math.sin(j * 0.9 + L.seed); for (let e = -w; e <= w; e += 0.5) { const X = Math.floor(p.cx + Math.cos(ax) * j * g - Math.sin(ax) * e), Y = Math.floor(p.cy + Math.sin(ax) * j * g + Math.cos(ax) * e); if ((1 - t) * 1.5 * k * p.alpha > bayer(X, Y)) fb.set(X, Y, t < 0.22 ? C.ice : t < 0.5 ? C.cyan : C.teal) } }
  for (let j = 1; j <= n; j++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.set(x + a * j, y + b * j, j < n * 0.5 ? C.white : C.starWhiteBlue)
  fb.set(x, y, C.white); fb.emit(x, y, C.starWhiteBlue, 3 + 9 * s)
}
/* Tides: a long tail flung away from the partner and a bridge toward it, thinning and breaking into knots. */
export function tailPoints(L: Look): { x: number; y: number; w: number; l: number; s: number }[] {
  const t = L.tail; if (!t || t.near <= 0.02) return []
  const out = [], hand = L.hand
  for (const c of [{ a: t.ang + Math.PI * 0.82, sw: 1.75, len: 1.35, b: 1 }, { a: t.ang - 0.55 * hand, sw: 0.75, len: 1.0 * Math.min(1.6, t.d * 1.1), b: 0.7 }]) for (let i = 0; i <= 140; i++) { const s = i / 140, r = 0.55 + c.len * s, a = c.a - hand * c.sw * s; out.push({ x: r * Math.cos(a), y: r * Math.sin(a) * 0.85, w: mix(0.1, 0.05, s) * (0.7 + 0.6 * vnoise(s * 11, c.a, L.seed + 3)), l: c.b * t.near * (1 - s) ** 0.7 * (0.55 + 0.75 * vnoise(s * 16, 5 + c.a, L.seed + 4)), s }) }
  return out
}
export function tailsA(fb: Framebuffer, L: Look, p: Place): void {
  const pts = tailPoints(L); if (!pts.length) return
  const R = p.Rpx, lum = new Map<number, number>(), W = fb.width
  for (const q of pts) { const X = p.cx + q.x * R, Y = p.cy + q.y * R, s = Math.max(0.6, q.w * R * mix(1, 0.6, sm(25, 80, R))), n = Math.ceil(s * 2); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const px = Math.floor(X) + x, py = Math.floor(Y) + y; if (px < 0 || py < 0 || px >= W || py >= fb.height) continue; const g = q.l * Math.exp(-((px + 0.5 - X) ** 2 + (py + 0.5 - Y) ** 2) / (2 * s * s)); const k = py * W + px; if (g > (lum.get(k) ?? 0)) lum.set(k, g) } }
  for (const [k, l] of lum) { const x = k % W, y = (k - x) / W, i = step(Math.pow(l, 0.7) * 6.2 * p.alpha, x, y); if (i >= 1) fb.pixels[k] = BLUE[Math.min(5, i + 1)] }
}
