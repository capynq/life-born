/* How the game would draw A and B: the turning field is baked once face-on, then sampled per pixel with tilt and turn as one affine map. */
import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer, CLOUD_FACTOR } from './src/render/cloudLayer'
import { C } from './src/render/palette'
import { bayer } from './src/render/dither'
import { h01, mix, sm, type Look } from './look'
import { ballLight, discField, type F } from './field'
import { core, geo, hazeA, qAt, type Place } from './paintA'
import { dens, ballB } from './paintB'
const EXT = 1.12
export interface Spr { n: number; p0: Float32Array; p1: Float32Array; p2: Float32Array; p3: Float32Array; ball: Float32Array }
const POW = new Float32Array(1025); for (let i = 0; i <= 1024; i++) POW[i] = Math.pow((i / 1024) * 1.3, 0.62)
const pw = (v: number): number => POW[v <= 0 ? 0 : v >= 1.25 ? 984 : (v * 787.7) | 0]
const GRAIN = new Float32Array(4096); for (let i = 0; i < 4096; i++) GRAIN[i] = 2.2 * h01(991, i) ** 2 - 0.75
export const resOf = (R: number): number => { const need = 2 * EXT * R * 1.15, s = Math.ceil(Math.log(need / 16) / Math.log(1.35)); return Math.round(16 * 1.35 ** Math.max(0, s)) }
/* rows y0..y1 of the sprite, so a build can be cut into slices */
export function bakeRows(d: 'A' | 'B', L: Look, R: number, s: Spr, y0: number, y1: number, one = 0): void {
  const n = s.n, g = geo(L), ss = one || (R < 14 ? 3 : 2), fine = sm(10, 40, R), f: F = { old: 0, young: 0, dust: 0, knot: 0, pink: false }, ca = Math.cos(L.pa), sa = Math.sin(L.pa), q = L.disc > 0.35 ? qAt(L, R) : 1, qb = L.disc > 0.35 ? mix(q, 1, 0.55) : L.q, e = Math.max(0.018, 0.9 / R)
  for (let y = y0; y < y1; y++) for (let x = 0; x < n; x++) {
    let a0 = 0, a1 = 0, a2 = 0, a3 = 0, bb = 0
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const a = ((x + (i + 0.5) / ss) / n * 2 - 1) * EXT, b = ((y + (j + 0.5) / ss) / n * 2 - 1) * EXT, r = Math.hypot(a, b) || 1e-6
      if (r > EXT) continue
      if (d === 'A') { discField(g, a, b, fine, f); a0 += f.old; a1 += f.young; a2 += f.dust; if (f.knot > 0.25) a3 += f.pink ? -f.knot : f.knot } else { const v = dens(L, a, b, fine); a0 += v; a1 += v - dens(L, a - (a / r) * e * 1.6, b - (b / r) * e * 1.6, fine) }
      const u = a * ca + b * sa, v = -a * sa + b * ca; bb += ballLight(L, u, v / qb)
    }
    const k = y * n + x, m = ss * ss; s.p0[k] = a0 / m; s.p1[k] = a1 / m; s.p2[k] = a2 / m; s.p3[k] = a3 / m
    s.ball[k] = d === 'B' && L.disc < 0.35 && L.clump < 0.5 ? ballB(L, ((x + 0.5) / n * 2 - 1) * EXT, ((y + 0.5) / n * 2 - 1) * EXT, bb / m) : bb / m
  }
}
export function bake(d: 'A' | 'B', L: Look, R: number, n = resOf(R)): Spr { const s: Spr = { n, p0: new Float32Array(n * n), p1: new Float32Array(n * n), p2: new Float32Array(n * n), p3: new Float32Array(n * n), ball: new Float32Array(n * n) }; bakeRows(d, L, R, s, 0, n); return s }
const OY = [C.abyss, C.maroon, C.rust, C.ochre, C.desert, C.starYellow, C.starPale], OL = [C.abyss, C.maroon, C.rust, C.ember, C.starOrange, C.starYellow, C.starPale], BLUE = [C.abyss, C.deep, C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.starBlue, C.starWhiteBlue]
const HOT = [C.maroon, C.rust, C.ember, C.peach, C.peach, C.starYellow], MID = [C.plum, C.violet, C.violet, C.orchid, C.peach, C.peach], RIM = [C.deep, C.indigo, C.teal, C.cyan, C.cyan, C.ice], BALL = [C.plum, C.rust, C.ember, C.peach, C.starYellow, C.starPale], DEEP = [C.abyss, C.plum, C.violet, C.orchid, C.orchid, C.peach]
const st1 = (v: number, x: number, y: number, seam: number): number => { const i = Math.floor(v); return (v - i - 1 + seam) / seam > bayer(x, y) ? i + 1 : i }
export let pixels = 0; export const zero = (): void => { pixels = 0 }
export function drawBaked(d: 'A' | 'B', fb: Framebuffer, cl: CloudLayer | null, L: Look, p: Place, s: Spr): void {
  const W = fb.width, H = fb.height, R = p.Rpx, n = s.n, disc = L.disc > 0.35, ca = Math.cos(L.pa), sa = Math.sin(L.pa), q = disc ? qAt(L, R) : 1, ct = Math.cos(-p.turn), st = Math.sin(-p.turn), k = n / (2 * EXT * R), al = p.alpha, near = h01(L.seed, 15) < 0.5 ? 1 : -1
  const ax = (ca * ct + (sa / q) * st) * k, bx = (ca * st - (sa / q) * ct) * k, ay = (sa * ct - (ca / q) * st) * k, by = (sa * st + (ca / q) * ct) * k, h = n / 2, ext = R * EXT, old = L.gold > 0.5 ? OL : OY, gr = (1 - L.disc * 0.8) * (1 - L.clump) * sm(8, 24, R), tilt = 1 - q, belt = tilt > 0.45 && disc ? (0.25 + 0.75 * sm(0.03, 0.2, L.gas)) * tilt * 1.2 : 0
  const fine = sm(10, 40, R), life = sm(0.03, 0.2, L.gas), l0 = mix(1.4, 2.3, fine), l1 = mix(0.6, 1.5, fine), cutA = (1 - al) * 0.22, cutB = (1 - al) * 0.25, px = fb.pixels
  /* a tilted disc fills a thin ellipse: only the rows' own span is visited */
  const x0 = Math.max(0, Math.floor(p.cx - ext)), x1 = Math.min(W - 1, Math.ceil(p.cx + ext)), y0 = Math.max(0, Math.floor(p.cy - ext)), y1 = Math.min(H - 1, Math.ceil(p.cy + ext))
  const gx = Math.floor(p.cx), gy = Math.floor(p.cy), n2 = (h - 0.5) * (h - 0.5)
  for (let y = y0; y <= y1; y++) { const dy = y + 0.5 - p.cy
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - p.cx, A = dx * ax + dy * ay, B = dx * bx + dy * by, rr2 = A * A + B * B
      const bu = dx * k, bv = dy * k, inBall = bu * bu + bv * bv < n2; if (rr2 >= n2 && !inBall) continue
      const j = rr2 < n2 ? ((B + h) | 0) * n + ((A + h) | 0) : -1, ball = inBall ? s.ball[((bv + h) | 0) * n + ((bu + h) | 0)] : 0
      let c = -1; pixels++
      if (d === 'A') {
        const fo = j < 0 ? 0 : s.p0[j], fy = j < 0 ? 0 : s.p1[j]; let du = j < 0 ? 0 : s.p2[j]; const kk = j < 0 ? 0 : s.p3[j], front = (-dx * sa + dy * ca) * near > 0
        du *= front ? 1 + tilt : 1 - 0.75 * tilt
        if (belt > 0 && front) { const rr = Math.sqrt(rr2) / (k * R), z = (rr - 0.27) / 0.055; if (z > -2.5 && z < 2.5) du = Math.max(du, belt * Math.exp(-z * z)) }
        const keep = 1 - Math.min(0.88, du); let o = fo * keep + ball * (front ? keep : 1); const yv = fy * keep, dd = du * (fo + fy + ball * 0.6)
        if (gr > 0) { const e = Math.sqrt(dx * dx + dy * dy) / R; if (e > 0.05) o *= 1 + gr * sm(0.05, 0.4, e) * GRAIN[((x - gx) * 37 + (y - gy) * 1013 + L.seed) & 4095] }
        const lo = pw(o) * al - cutA, ln = pw(yv) * al - cutA * 0.8, kn = Math.abs(kk) * al
        if (kn > 0.42 && R > 9) c = kk < 0 ? (kn > 0.72 ? C.orchid : C.violet) : kn > 0.72 ? C.starWhiteBlue : C.starBlue
        else if (lo * 1.12 >= ln) { const v = lo * 6.1, i = st1(v, x, y, v < 1 && R > 26 ? 0.8 : 0.42); if (i >= 1) c = old[i > 6 ? 6 : i] }
        else { const t = ln * 7.9, v = t < 3.2 ? t - 0.75 * (1 - sm(1.2, 3.2, t)) : t, i = st1(v, x, y, v < 2.2 ? 1 : 0.42); if (i >= 1) c = BLUE[i > 7 ? 7 : i] }
        if (c >= 0 && kn < 0.42 && ball < 0.5 + 0.4 * sm(0.1, 0.2, L.gas) && dd * al > 0.035 + 0.1 * bayer(x + 1, y + 2)) c = o > yv ? (lo > 0.5 ? C.rust : C.maroon) : dd > 0.12 ? C.maroon : C.plum
      } else {
        const D = j < 0 ? 0 : s.p0[j], S = j < 0 ? 0 : s.p1[j], rr = Math.sqrt(rr2) / (k * R), lit = S > 0 ? S * l0 : 0, glow = Math.exp(-rr / 0.42)
        const t = (D * (0.42 + 0.62 * glow) + lit * (0.45 + 0.7 * glow) - (S < 0 ? -S * l1 : 0)) * al - cutB, bb = pw(ball * (1 - Math.min(0.75, D * 0.7 * L.disc))) * al - cutB
        if (bb * 1.05 > t + 0.12) { const i = st1(bb * 6.6 - 0.75, x, y, 0.95); if (i >= 1) c = (disc ? HOT : BALL)[i > 6 ? 5 : i - 1] }
        else { const i = st1(t * 6.4, x, y, 0.5); if (i >= 1) { const z = rr + (bayer(x + 2, y + 1) - 0.5) * 0.12, ramp = z < 0.26 ? HOT : z < 0.52 ? MID : life > 0.3 && (lit > 0.12 || z > 0.72) ? RIM : DEEP; c = ramp[i > 6 ? 5 : i - 1] } }
      }
      if (c >= 0) px[y * W + x] = c
    } }
  if (cl) { if (d === 'A') hazeA(cl, L, p, 1); else { const F2 = CLOUD_FACTOR; cl.depositBlob(p.cx / F2, p.cy / F2, (0.24 * R + 2) / F2, 1, 0.66, 0.36, 1.1 * al); cl.depositBlob(p.cx / F2, p.cy / F2, (0.55 * R + 3) / F2, 0.85, 0.36, 0.7, (L.disc < 0.35 ? 0.8 : 0.45) * al) } }
  if (d === 'B') fb.emit(p.cx, p.cy, C.starYellow, 1.5 * al * Math.min(3, R / 12))
  if (L.feed > 0.05) core(fb, L, p)
}
