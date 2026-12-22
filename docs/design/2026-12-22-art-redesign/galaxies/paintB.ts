import { Framebuffer } from './src/render/framebuffer'
import { CloudLayer, CLOUD_FACTOR } from './src/render/cloudLayer'
import { C } from './src/render/palette'
import { bayer } from './src/render/dither'
import { h01, mix, sm, type Look } from './look'
import { armTheta, ballLight, vnoise } from './field'
import { core, geo, qAt, step, tailPoints, type Place } from './paintA'
/* B: dust as clouds with a lit side. The core is the lamp; every cloud is bright toward it and black away from it. */
const HOT = [C.maroon, C.rust, C.ember, C.peach, C.peach, C.starYellow]
const MID = [C.plum, C.violet, C.violet, C.orchid, C.peach, C.peach]
const RIM = [C.deep, C.indigo, C.teal, C.cyan, C.cyan, C.ice]
const BALL = [C.plum, C.rust, C.ember, C.peach, C.starYellow, C.starPale]
const DEEP = [C.abyss, C.plum, C.violet, C.orchid, C.orchid, C.peach]
export function dens(L: Look, a: number, b: number, fine: number): number {
  const g = geo(L), r = Math.hypot(a, b); if (r > 1.15) return 0
  const th = Math.atan2(b, a)
  /* round billows, only a little drawn out along the arms */
  const wd = 0.55 * L.disc * L.hand * g.cot * Math.log(r + 0.12), cw = Math.cos(wd), sw = Math.sin(wd), A = a * cw - b * sw, B0 = a * sw + b * cw
  const n1 = vnoise(A * 6.5 + 50, B0 * 6.5 + 50, L.seed + 5), n2 = vnoise(A * 14 + 50, B0 * 14 + 50, L.seed + 9), n3 = vnoise(A * 29 + 50, B0 * 29 + 50, L.seed + 13)
  const n = 0.5 * (1 - Math.abs(2 * n1 - 1)) * 1.1 + 0.32 * n2 + 0.13 * (fine * n3 + (1 - fine) * 0.5) + 0.03
  let arm = 0; for (let k = 0; k < g.arms.length; k++) { let d = (th - armTheta(g, k, Math.max(0.02, r))) * L.hand; d -= 6.28318 * Math.round(d / 6.28318); const w = (L.arms === 2 ? 0.95 : L.arms === 3 ? 0.7 : 0.55) * mix(1.15, 0.85, r); arm = Math.max(arm, Math.exp(-((Math.abs(d) / w) ** 2.6)) * g.arms[k].amp * (1 - sm(g.arms[k].len - 0.1, g.arms[k].len + 0.06, r))) }
  const disc = L.disc * (arm * 1.05 + 0.13) * sm(0.24, 0.8, n) * 1.25 * sm(0.09, 0.24, r)
  let cl = 0; if (L.clump > 0.02) { for (let c = 0; c < 4; c++) { const ca = h01(L.seed, 600 + c) * 6.28, cr = 0.42 * Math.sqrt(h01(L.seed, 610 + c)), x = a - cr * Math.cos(ca), y = b - cr * Math.sin(ca) * 0.75; cl = Math.max(cl, Math.exp(-(x * x + y * y) / (2 * (0.17 + 0.1 * h01(L.seed, 620 + c)) ** 2))) } cl *= L.clump * sm(0.2, 0.72, n) * 1.3 }
  return Math.max(disc, cl) * (1 - sm(0.8, 1.1, r))
}
/* a ball's dust belt and the shells left by the galaxies it ate */
export function ballB(L: Look, dx: number, dy: number, B: number): number {
  const ba = h01(L.seed, 12) * 3.1416, u = dx * Math.cos(ba) + dy * Math.sin(ba), v = -dx * Math.sin(ba) + dy * Math.cos(ba) - 0.05 * Math.sin(u * 7 + L.seed % 6), belt = Math.exp(-((v / (0.045 + 0.05 * Math.abs(u))) ** 2)) * (1 - sm(0.3, 0.6, Math.abs(u))) * (0.35 + 1.1 * vnoise(u * 13 + 40, v * 16 + 40, L.seed + 44)) * sm(0.04, 0.12, L.gas); B *= 1 - Math.min(0.9, belt * 1.5); B += 0.05 * (1 - L.gold) * belt
      for (let k = 0; k < 4; k++) { const Rk = 0.36 + 0.16 * k + 0.05 * h01(L.seed, 71 + k), th = Math.atan2(dy, dx) - h01(L.seed, 75 + k) * 6.28, w = sm(-0.1, 0.75, Math.cos(th)), z = Math.hypot(dx, dy); B += 0.2 * w * sm(Rk - 0.13, Rk, z) * (1 - sm(Rk, Rk + 0.02, z)) * (1 - 0.18 * k) }
  return B
}
export function paintB(fb: Framebuffer, cl: CloudLayer | null, L: Look, p: Place): void {
  const W = fb.width, H = fb.height, R = p.Rpx, ca = Math.cos(L.pa), sa = Math.sin(L.pa), q = L.disc > 0.35 ? qAt(L, R) : 1, qb = L.disc > 0.35 ? mix(q, 1, 0.55) : L.q, ct = Math.cos(-p.turn), st = Math.sin(-p.turn), fine = sm(10, 40, R), ext = R * 1.12, ss = R < 20 ? 3 : 2, al = p.alpha, cut = (1 - al) * 0.25
  const life = sm(0.03, 0.2, L.gas), e = Math.max(0.018, 0.9 / R)
  for (let y = Math.max(0, Math.floor(p.cy - ext)); y <= Math.min(H - 1, p.cy + ext); y++) for (let x = Math.max(0, Math.floor(p.cx - ext)); x <= Math.min(W - 1, p.cx + ext); x++) {
    let D = 0, S = 0, B = 0, rr = 0
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const dx = (x + (i + 0.5) / ss - p.cx) / R, dy = (y + (j + 0.5) / ss - p.cy) / R, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, a = u * ct - (v / q) * st, b = u * st + (v / q) * ct, r = Math.hypot(a, b) || 1e-6
      const d = dens(L, a, b, fine), di = dens(L, a - (a / r) * e * 1.6, b - (b / r) * e * 1.6, fine)
      D += d; S += d - di; B += ballLight(L, u, v / qb); rr += r
    }
    const n = ss * ss; D /= n; S /= n; B /= n; rr /= n
    /* lit side: density rises outward from the lamp */
    const lit = Math.max(0, S * mix(1.4, 2.3, fine)), glow = Math.exp(-rr / 0.42)
    let t = D * (0.42 + 0.62 * glow) + lit * (0.45 + 0.7 * glow) - Math.max(0, -S * mix(0.6, 1.5, fine)), c = -1
    t = t * al - cut
    if (L.disc < 0.35 && L.clump < 0.5) B = ballB(L, (x + 0.5 - p.cx) / R, (y + 0.5 - p.cy) / R, B)
    const bb = Math.pow(Math.min(1.2, B * (1 - Math.min(0.75, D * 0.7 * L.disc))), 0.6) * al - cut
    if (bb * 1.05 > t + 0.12) { const i = step(bb * 6.6 - 0.75, x, y, 0.95); if (i >= 1) c = (L.disc > 0.35 ? HOT : BALL)[Math.min(5, i - 1)] }
    else { const i = step(t * 6.4, x, y, 0.5); if (i >= 1) { const z = rr + (bayer(x + 2, y + 1) - 0.5) * 0.12, ramp = z < 0.26 ? HOT : z < 0.52 ? MID : life > 0.3 && (lit > 0.12 || z > 0.72) ? RIM : DEEP; c = ramp[Math.min(5, i - 1)] } }
    if (c >= 0) fb.pixels[y * W + x] = c
  }
  if (cl) { const F = CLOUD_FACTOR; cl.depositBlob(p.cx / F, p.cy / F, (0.24 * R + 2) / F, 1, 0.66, 0.36, 1.1 * al); cl.depositBlob(p.cx / F, p.cy / F, (0.55 * R + 3) / F, 0.85, 0.36, 0.7, (L.disc < 0.35 ? 0.8 : 0.45) * al) }
  fb.emit(p.cx, p.cy, C.starYellow, 1.5 * al * Math.min(3, R / 12))
  if (L.feed > 0.05) core(fb, L, p)
}
export function tailsB(fb: Framebuffer, L: Look, p: Place): void {
  const R = p.Rpx, W = fb.width, lum = new Map<number, number>()
  for (const q of tailPoints(L)) { const X = p.cx + q.x * R, Y = p.cy + q.y * R, s = Math.max(0.6, q.w * R * mix(1, 0.6, sm(25, 80, R))), n = Math.ceil(s * 2); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const px = Math.floor(X) + x, py = Math.floor(Y) + y; if (px < 0 || py < 0 || px >= W || py >= fb.height) continue; const g = q.l * Math.exp(-((px + 0.5 - X) ** 2 + (py + 0.5 - Y) ** 2) / (2 * s * s)) * (0.5 + 0.9 * vnoise(px / (R * 0.12), py / (R * 0.12), L.seed + 8)); const k = py * W + px; if (g > (lum.get(k) ?? 0)) lum.set(k, g) } }
  for (const [k, l] of lum) { const x = k % W, y = (k - x) / W, i = step(Math.pow(l, 0.7) * 5.5 * p.alpha, x, y); if (i >= 1) fb.pixels[k] = [C.plum, C.violet, C.violet, C.orchid][Math.min(3, i - 1)] }
}
