import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer } from './src/render/cloudLayer'
import { C } from './src/render/palette'
import { h01, mix, sm, type Look } from './look'
import { core, geo, qAt, hazeA, tailPoints, type Place } from './paintA'
/* C: a galaxy is its stars. Each point is one star on its own orbit; arms are where orbits crowd, and a star turns blue as it passes through one. */
const OLD = [C.maroon, C.rust, C.ember, C.starOrange, C.peach, C.starYellow]
const NEW = [C.oceanDeep, C.oceanMid, C.ocean, C.oceanShallow, C.oceanShallow, C.starBlue]
interface Pt { a: number; th: number; z: number; l: number; kind: number; h: number }
const sets = new WeakMap<Look, Pt[]>()
const N = 3600
function points(L: Look): Pt[] {
  let s = sets.get(L); if (s) return s
  s = []; const fb = L.disc > 0.35 ? 0.24 : 1 - 0.75 * L.clump, fc = L.disc > 0.35 ? 0 : L.clump * 0.75
  for (let k = 0; k < N; k++) {
    const H = (i: number): number => h01(L.seed ^ Math.imul(k + 1, 2654435761), i), u = H(1), l = 0.55 + 1.3 * H(4) ** 3
    if (H(0) < fc) { const c = Math.floor(H(5) * 4), ca = h01(L.seed, 600 + c) * 6.28, cr = 0.42 * Math.sqrt(h01(L.seed, 610 + c)), g = (0.075 + 0.06 * h01(L.seed, 620 + c)) * Math.sqrt(-2 * Math.log(1 - u * 0.98)), x = cr * Math.cos(ca) + g * Math.cos(H(2) * 6.283), y = cr * Math.sin(ca) * 0.75 + g * Math.sin(H(2) * 6.283); s.push({ a: Math.hypot(x, y), th: Math.atan2(y, x), z: 0, l, kind: 2, h: H(9) }) }
    else if (H(0) < fc + fb * (1 - fc)) { const r = L.disc > 0.35 ? L.bulge * 0.95 * -Math.log(1 - u * 0.985) * 0.75 : 0.03 + 0.95 * u ** 2.6; const w = H(3) * 2 - 1; s.push({ a: r * Math.sqrt(1 - w * w), th: H(2) * 6.283, z: r * w, l, kind: 0, h: H(9) }) }
    else s.push({ a: 0.06 + 0.92 * Math.min(1, -Math.log(1 - u * 0.93) * 0.36), th: H(2) * 6.283, z: (H(3) - 0.5) * 0.05, l, kind: 1, h: H(9) })
  }
  sets.set(L, s); return s
}
let O = new Float32Array(0), Y = new Float32Array(0), T: number[] = []
export function paintC(fb: Framebuffer, cl: CloudLayer | null, L: Look, p: Place, _r?: unknown, t = 0): void {
  const W = fb.width, H = fb.height, R = p.Rpx, g = geo(L), pts = points(L); if (O.length < W * H) { O = new Float32Array(W * H); Y = new Float32Array(W * H) } T.length = 0
  const n = Math.min(N, Math.round(120 + R * R * 1.4)), ca = Math.cos(L.pa), sa = Math.sin(L.pa), q = L.disc > 0.35 ? qAt(L, R) : 1, sq = Math.sqrt(1 - q * q), rough = L.disc > 0.35 ? 1 : L.q, m = L.arms, life = sm(0.03, 0.2, L.gas)
  /* fewer points as real stars arrive, dropped in a fixed order */
  const keep = p.alpha, dose = Math.min(1.5, (R * R * 0.55) / n + 0.35)
  for (let k = 0; k < n; k++) {
    const s = pts[k]; if (s.h > keep) continue
    let th = s.th + p.turn * (L.disc > 0.35 && s.kind === 1 ? 0.55 / (s.a + 0.2) : 1), blue = 0
    if (s.kind === 1) {
      const psi = armTheta0(g, s.a) + p.turn, w = th - psi, bar = s.a < g.r0 ? 1 : 0
      th -= ((bar ? 0.85 : 1.08) * L.disc / (bar ? 2 : m)) * Math.sin((bar ? 2 : m) * (bar ? th - armTheta0(g, g.r0) - p.turn : w)) * (0.85 + 0.3 * s.h)
      const c = Math.cos(m * (th - psi)); blue = bar ? 0 : sm(0.0, 0.6, c) * (0.12 + 0.95 * life)
      /* a dark lane just inside each arm */
      const d = Math.cos(m * (th - psi) - L.hand * 1.5); if (!bar && L.disc > 0.6 && (d > 0.72 || c < -0.35 - 0.6 * s.h) && s.l < 1.6) continue
    } else if (s.kind === 2) blue = 0.9
    const a = s.a * Math.cos(th), b = s.a * Math.sin(th), u = a, v = (b * q + s.z * sq) * rough, x = Math.floor(p.cx + (u * ca - v * sa) * R), y = Math.floor(p.cy + (u * sa + v * ca) * R)
    if (x < 0 || y < 0 || x >= W || y >= H) continue
    const i = y * W + x; if (O[i] === 0 && Y[i] === 0) T.push(i)
    if (blue > s.h * 0.9 + 0.05) Y[i] += s.l * dose * 1.35; else O[i] += s.l * dose * (s.kind === 0 ? 1 : 0.7)
  }
  for (const i of T) { const o = O[i], b = Y[i], v = Math.log2(1 + 1.6 * (o + b)) * 1.55; fb.pixels[i] = (b > o ? NEW : OLD)[Math.min(5, Math.max(0, Math.floor(v)))]; O[i] = Y[i] = 0 }
  if (life > 0.2 && R > 16 && L.disc + L.clump > 0.3) for (const k of g.knots) if (k.pink && h01(L.seed, Math.round(k.a * 999) + 5000) < keep) { const c = Math.cos(p.turn), z = Math.sin(p.turn), a = k.a * c - k.b * z, b = (k.a * z + k.b * c) * q, x = p.cx + (a * ca - b * sa) * R, y = p.cy + (a * sa + b * ca) * R; fb.set(x, y, C.orchid); if (R > 34) { fb.set(x + 1, y, C.violet); fb.set(x, y + 1, C.violet) } }
  if (cl) hazeA(cl, L, p, 0.8)
  if (L.feed > 0.05) core(fb, L, p)
  void t; void mix
}
const armTheta0 = (g: ReturnType<typeof geo>, r: number): number => g.L.phase - g.L.hand * g.cot * Math.log(Math.max(0.05, r) / 0.2)
export function tailsC(fb: Framebuffer, L: Look, p: Place): void {
  const pts = tailPoints(L); if (!pts.length) return; const n = Math.round(60 + p.Rpx * 9)
  for (let k = 0; k < n; k++) { const q = pts[Math.floor(h01(L.seed, 7000 + k) ** 1.4 * pts.length)], g = h01(L.seed, 8000 + k) + h01(L.seed, 9000 + k) - 1, e = h01(L.seed, 9500 + k) + h01(L.seed, 9900 + k) - 1; if (h01(L.seed, 9990 + k) > p.alpha * (0.35 + q.l)) continue; const x = p.cx + (q.x + g * q.w * 1.9) * p.Rpx, y = p.cy + (q.y + e * q.w * 1.9) * p.Rpx; fb.set(x, y, k % 9 === 0 ? C.starBlue : k % 3 === 0 ? C.ocean : C.oceanMid) }
}
