/* Redesign: neutron stars. One call for every variant and size: a turning ball in 3D with its magnetic poles, and round it whatever its data gives it. */
import { Framebuffer } from './src/render/framebuffer'
import { C } from './src/render/palette'
import { dput, pick, put, T, thr, u } from './nh'
const TAU = Math.PI * 2
export { T }
export interface Neutron {
  R: number; t: number; axis: number
  tilt?: number
  turn: number
  beam?: number
  blur?: number
  loops?: 'thin' | 'bright'
  flare?: number
  nebula?: number
  ring?: number
  heat: number
  reach: number
}
const HOT = [C.starBlue, C.starWhiteBlue, C.starWhiteBlue, C.white, C.white] as const
const BEAM = [C.indigo, C.teal, C.cyan, C.ice, C.white] as const
const MAG = [C.plum, C.violet, C.orchid, C.starWhiteBlue, C.white] as const
const WIND = [C.plum, C.violet, C.orchid, C.starWhiteBlue, C.white] as const
const COOL = [[C.deep, C.slate, C.steel, C.haze, C.mist], [C.abyss, C.navy, C.slate, C.steel, C.haze], [C.abyss, C.deep, C.navy, C.slate, C.steel]] as const
type V3 = [number, number, number]
/* Body frame (z = spin axis) to screen: the axis is tipped toward the viewer by `tilt` and turned to the screen angle `axis`. x right, y down, z to the viewer. */
function frameOf(n: Neutron): (v: V3) => V3 { const ti = n.tilt ?? 0.42, st = Math.sin(ti), ct = Math.cos(ti), a = n.axis + Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return ([x, y, z]) => { const Y = -(z * ct - y * st), Z = z * st + y * ct; return [x * c - Y * s, x * s + Y * c, Z] } }
const OFF = 0.72
const magOf = (ph: number, off = OFF): V3 => [Math.sin(off) * Math.cos(ph), Math.sin(off) * Math.sin(ph), Math.cos(off)]
const phase = (n: Neutron): number => (n.t / T) * TAU * n.turn
/* One beam as a true cone in space: its length and width on screen follow where it points; rings of light run out along it. */
function cone(fb: Framebuffer, cx: number, cy: number, n: Neutron, d: V3, k: number): void {
  const p = Math.hypot(d[0], d[1]), ux = d[0] / (p || 1), uy = d[1] / (p || 1), L = n.reach, ta = 0.16, w0 = Math.max(0.35, n.R * 0.22), len = L * p + n.R, S = Math.ceil(len + L * ta + 2)
  for (let y = Math.max(0, Math.floor(cy - S)); y <= Math.min(fb.height - 1, cy + S); y++) for (let x = Math.max(0, Math.floor(cx - S)); x <= Math.min(fb.width - 1, cx + S); x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, al = dx * ux + dy * uy; if (al < 0) continue
    const ac = Math.abs(dy * ux - dx * uy); if (ac > w0 + L * ta + 0.3) continue
    const z = al / Math.max(0.22, p); if (z > L) continue
    const w = w0 + z * ta, q = ac / (w + 0.3); if (q > 1 || Math.hypot(dx, dy) < n.R * 0.7) continue
    const wave = 0.5 + 0.5 * Math.sin((z / Math.max(6, L / 7) - (n.t / T) * 6) * TAU), v = k * (1 - z / L) ** 0.8 * (0.42 + 0.75 * (1 - q) ** 1.2 + 0.3 * wave * (1 - q))
    if (v < 0.12 + 0.24 * thr(x, y)) continue
    put(fb, x, y, pick(BEAM, v * 0.95, x, y), 0.3 * Math.min(1, v))
  }
}
/* A star turning far too fast to follow: the beams fill two hollow cones, bright on their walls, with a slow spiral running out. */
function fan(fb: Framebuffer, cx: number, cy: number, n: Neutron, near: boolean): void {
  const f = frameOf(n), L = n.reach, N = Math.ceil(TAU * L * Math.sin(OFF) * 1.3)
  for (const sg of [1, -1]) for (let i = 0; i < N; i++) {
    const ph = (i / N) * TAU, m = magOf(ph), d = f([m[0] * sg, m[1] * sg, m[2] * sg]); if (d[2] > 0 !== near) continue
    const p = Math.hypot(d[0], d[1]), step = 1 / Math.max(0.5, p), nz = f([Math.cos(OFF) * Math.cos(ph), Math.cos(OFF) * Math.sin(ph), -Math.sin(OFF) * sg])[2], limb = (1 - Math.abs(nz)) ** 3
    for (let z = n.R * 1.05; z < L; z += step) {
      const x = Math.floor(cx + d[0] * z), y = Math.floor(cy + d[1] * z), arm = 0.5 + 0.5 * Math.cos(ph * 2 - z * (TAU / (L * 0.42)) + (n.t / T) * TAU * 4), v = (n.beam ?? 1) * (1 - z / L) ** 0.8 * (0.24 + 0.4 * arm ** 2 + 0.75 * limb) * (near ? 1 : 0.8)
      if (v < 0.1 + 0.42 * thr(x, y)) continue
      put(fb, x, y, pick(BEAM, v * 0.95, x, y), 0.16 * v)
    }
  }
}
/* Dipole field lines, r = L sin^2 theta, carried round with the star: six thin petals. */
function loops(fb: Framebuffer, cx: number, cy: number, n: Neutron, near: boolean): void {
  const f = frameOf(n), ph = phase(n), m = magOf(ph), e1: V3 = [-Math.sin(ph), Math.cos(ph), 0], e2: V3 = [m[1] * e1[2] - m[2] * e1[1], m[2] * e1[0] - m[0] * e1[2], m[0] * e1[1] - m[1] * e1[0]]
  for (const [li, sz] of [2.7, 4.2].entries()) for (let j = 0; j < 6; j++) {
    const az = (j / 6) * TAU + li * 0.4, big = n.R * sz, t0 = Math.asin(Math.sqrt(1 / sz)), steps = Math.ceil(big * 3.6)
    for (let i = 0; i <= steps; i++) {
      const th = t0 + (Math.PI - 2 * t0) * (i / steps), r = big * Math.sin(th) ** 2, sr = r * Math.sin(th), cr = r * Math.cos(th), ca = Math.cos(az), sa = Math.sin(az)
      const p = f([e1[0] * sr * ca + e2[0] * sr * sa + m[0] * cr, e1[1] * sr * ca + e2[1] * sr * sa + m[1] * cr, e1[2] * sr * ca + e2[2] * sr * sa + m[2] * cr]); if (p[2] > 0 !== near || (!near && Math.hypot(p[0], p[1]) < n.R)) continue
      dput(fb, cx + p[0] - 0.5, cy + p[1] - 0.5, near ? (li ? C.teal : C.cyan) : C.indigo, near ? 0.85 : 0.6)
    }
  }
}
/* A magnetar's field: nested arcs seen edge-on, so the two wings always read; hot gas runs along them, and in turn one outer arc swells and lets go. */
function wings(fb: Framebuffer, cx: number, cy: number, n: Neutron, near: boolean): void {
  const f = frameOf(n), M = f(magOf(phase(n), 0.4)), p = Math.hypot(M[0], M[1]), e1: V3 = [-M[1] / p, M[0] / p, 0], e2: V3 = [-M[2] * e1[1], M[2] * e1[0], M[0] * e1[1] - M[1] * e1[0]], small = n.R < 2.5, R = small ? 1.6 : n.R, big = n.R > 6
  const line = (L: number, az: number, base: number, lead: number, fat: boolean): void => {
    const t0 = Math.asin(Math.sqrt(1 / L)), steps = Math.ceil(L * R * 3.2), ca = Math.cos(az), sa = Math.sin(az)
    for (let i = 0; i <= steps; i++) {
      const q = i / steps, th = t0 + (Math.PI - 2 * t0) * q, r = L * R * Math.sin(th) ** 2, sr = r * Math.sin(th), cr = r * Math.cos(th), z = e2[2] * sr * sa + M[2] * cr; if (z > 0 !== near) continue
      const x = Math.round(cx - 0.5 + e1[0] * sr * ca + e2[0] * sr * sa + M[0] * cr), y = Math.round(cy - 0.5 + e1[1] * sr * ca + e2[1] * sr * sa + M[1] * cr); if (!near && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < n.R) continue
      const run = ((q * 2 - (n.t / T) * 4 + lead) % 1 + 1) % 1, v = base * (1 - 0.35 * Math.sin(Math.PI * q)) + 0.42 * Math.exp(-(((run - 0.5) / 0.12) ** 2)) * Math.min(1, base * 1.6)
      if (v < 0.16 + 0.12 * thr(x, y)) continue
      put(fb, x, y, pick(MAG, v, x, y), 0.3 * v); if (fat) { const o = Math.abs(e1[0]) > 0.7 ? [0, 1] : [1, 0]; put(fb, x + o[0], y + o[1], pick(MAG, v - 0.14, x + o[0], y + o[1]), 0.15 * v) }
    }
  }
  const beat = ((n.t / T) * 2) % 1, turn = Math.floor((n.t / T) * 2) % 2
  for (const sd of [0, 1]) {
    const az = sd * Math.PI, mine = turn === sd
    line(2.1, az, 0.78, 0.1 + sd * 0.3, big)
    if (!small) line(3.3, az, 0.6, 0.45 + sd * 0.2, big)
    if (!small) for (const o of [-0.75, 0.75]) line(2.7, az + o, 0.34, 0.7 + o, false)
    line(small ? 4.2 : 4.9 + (mine ? 0.9 * beat * beat : 0), az, mine ? 0.42 + 0.5 * beat : 0.42, 0.8 + sd * 0.4, big && mine)
    if (!mine && beat < 0.8) line((small ? 4.2 : 5.8) + beat * (small ? 2 : 3.2), az, 0.95 * (1 - beat / 0.8), 0.2, big && beat < 0.4)
  }
}
/* The wind of a newborn pulsar: rings of light thrown out in its equator, and a plume along its axis. */
function nebula(fb: Framebuffer, cx: number, cy: number, n: Neutron, near: boolean): void {
  const f = frameOf(n), L = n.reach * 1.02, k = n.nebula!
  const hoop = (r: number, th: number, lit: number, seed: number): void => { const N = Math.ceil(TAU * r * 1.7); for (let i = 0; i < N; i++) { const a = (i / N) * TAU, w = 1 + 0.035 * Math.sin(a * 5 + seed) + 0.025 * Math.sin(a * 8 - seed), knot = 0.8 + 0.2 * Math.sin(a * 9 + seed * 2) + 0.16 * Math.sin(a * 4 - (n.t / T) * TAU + seed), dop = 0.86 + 0.3 * Math.cos(a + 0.6); for (let b = -th; b <= th; b += 0.75) { const p = f([(r * w + b) * Math.cos(a), (r * w + b) * Math.sin(a), 0]); if (p[2] > 0 !== near) continue; if (!near && Math.hypot(p[0], p[1]) < n.R) continue; const x = Math.floor(cx + p[0]), y = Math.floor(cy + p[1]), v = lit * knot * dop * (1 - 0.6 * Math.abs(b) / (th + 0.01)) * (near ? 1 : 0.85); if (v > 0.12 + 0.2 * thr(x, y)) put(fb, x, y, pick(WIND, v * 0.95, x, y), 0.2 * v) } } }
  for (let q = 0; q < 2; q++) { const g = ((n.t / T) * 1 + q / 2) % 1, r = n.R * 2.4 + (L - n.R * 2.4) * g; hoop(r, Math.max(0.5, L * 0.1 * (0.4 + g)), k * Math.min(1, g * 5) * Math.min(1, (1 - g) * 1.6) * (0.82 - 0.3 * g), q * 1.7) }
  hoop(n.R * 2.15, Math.max(0.5, n.R * 0.3), k * 1.05, 0.4)
  for (const sg of [1, -1]) { const d = f([0, 0, sg]); if (d[2] > 0 !== near) continue; const p = Math.hypot(d[0], d[1]), ux = d[0] / p, uy = d[1] / p, len = L * 0.95 * p; for (let z = n.R; z < len; z += 0.7) { const w = n.R * 0.2 + z * 0.09, bend = 0.09 * z * Math.sin(z / len * 5 - (n.t / T) * TAU); for (let b = -w; b <= w; b += 0.7) { const x = Math.floor(cx + ux * z - uy * (b + bend)), y = Math.floor(cy + uy * z + ux * (b + bend)), v = k * (1 - z / len) * (1 - 0.6 * Math.abs(b) / w) * (0.65 + 0.35 * Math.sin((z / len * 3 - (n.t / T) * 4) * TAU)); if (v > 0.12 + 0.25 * thr(x, y)) put(fb, x, y, pick(WIND, v * 0.95, x, y), 0.15 * v) } } }
}
/* What is left of the white dwarf it swallowed: a thin ring of ember dust in its equator. */
function ring(fb: Framebuffer, cx: number, cy: number, n: Neutron, near: boolean): void {
  const f = frameOf(n), a0 = n.R * 1.75, a1 = n.R * 3.1, R4 = [C.maroon, C.starRed, C.starOrange, C.starYellow, C.starPale]
  for (let r = a0; r < a1; r += 0.6) { const N = Math.ceil(TAU * r * 1.6), e = (r - a0) / (a1 - a0), w = Math.round(1 + (1 - e) * 3) * 2; for (let i = 0; i < N; i++) { const a = (i / N) * TAU, p = f([r * Math.cos(a), r * Math.sin(a), 0]); if (p[2] > 0 !== near) continue; if (!near && Math.hypot(p[0], p[1]) < n.R) continue; const x = Math.floor(cx + p[0]), y = Math.floor(cy + p[1]), v = n.ring! * (0.78 - 0.45 * e + 0.2 * Math.sin(a * 2 - (n.t / T) * TAU * w / 2 + e * 9) + (e > 0.42 && e < 0.56 ? -0.4 : 0)); if (v > 0.1 + 0.2 * thr(x, y)) put(fb, x, y, pick(R4, v, x, y), 0.14 * v) } }
}
function ball(fb: Framebuffer, cx: number, cy: number, n: Neutron): void {
  const f = frameOf(n), ph = phase(n), R = n.R, bright = n.loops === 'bright', md = magOf(ph, bright ? 0.4 : OFF), m = f(md), hot = n.heat >= 1, squash = n.ring !== undefined || n.blur ? 0.9 : 1, a = n.axis + Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a)
  if (R < 2) {
    if (n.heat < 0.15) { put(fb, cx, cy, C.steel, 0.05); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(fb, cx + i, cy + j, C.navy); return }
    const [p, q] = hot ? [C.white, bright ? C.orchid : C.starWhiteBlue] : [C.mist, C.steel]
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!(i && j) || hot) put(fb, cx + i, cy + j, i || j ? (i && j ? (bright ? C.violet : C.starBlue) : q) : p, hot ? 0.45 : 0.08); if (!hot) { const g = Math.cos(ph); if (g > 0) put(fb, cx + Math.round(Math.sin(ph)), cy, C.ember) } return
  }
  if (hot) { const G = R * 1.75; for (let y = Math.floor(cy - G); y <= cy + G; y++) for (let x = Math.floor(cx - G); x <= cx + G; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d < R || d > G) continue; const v = 1 - (d - R) / (G - R); if (v * v * 0.95 > thr(x, y)) put(fb, x, y, bright ? (v > 0.6 ? C.orchid : C.violet) : v > 0.6 ? C.starBlue : C.ocean, 0.3 * v) } }
  const inv = (x: number, y: number, z: number): V3 => { const ti = n.tilt ?? 0.42, X = x * ca + y * sa, Y = -x * sa + y * ca, s = Math.sin(ti), c = Math.cos(ti); return [X, Y * s + z * c, -Y * c + z * s] }
  const cr = COOL[n.heat > 0.6 ? 0 : n.heat > 0.15 ? 1 : 2]
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const dx = (x + 0.5 - cx) / R, dy = (y + 0.5 - cy) / R, X = dx * ca + dy * sa, Y = (-dx * sa + dy * ca) / squash, d2 = X * X + Y * Y; if (d2 > 1) continue
    const mu = Math.sqrt(1 - d2), b = inv(X * ca - Y * sa, X * sa + Y * ca, mu), pole = Math.abs(b[0] * md[0] + b[1] * md[1] + b[2] * md[2]), lon = Math.atan2(b[1], b[0]) - ph, lat = Math.asin(Math.max(-1, Math.min(1, b[2])))
    if (hot) {
      let v = 0.42 + 0.5 * mu; if (!n.blur && pole > 0.93) v = 1
      if (n.blur) v += 0.16 * Math.cos(lat * 9)
      let c = pick(HOT, v, x, y)
      if (bright) { const k = crack(lon, lat); c = pick([C.orchid, C.starWhiteBlue, C.white, C.white], 0.3 + 0.6 * mu, x, y); if (k < 0.075) c = mu < 0.45 ? C.plum : C.violet; if (pole > 0.93) c = C.white }
      put(fb, x, y, c, 0.45)
    } else {
      const k = crack(lon, lat), warm = n.heat > 0.6 ? 2 : n.heat > 0.15 ? 1 : 0, lit = 0.14 + 0.8 * mu * (0.7 + 0.3 * (dx * -0.6 - dy * 0.7 + 0.3))
      const grain = band8(lon, lat), ramp = [[C.abyss, C.maroon, C.maroon, C.starDeepRed, C.starDeepRed, C.starRed], [C.maroon, C.starDeepRed, C.starRed, C.starRed, C.starOrange, C.starYellow], [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white]][warm]
      let c = pick(cr, lit + (cell - 0.5) * 0.34 + (grain - 0.5) * 0.2, x, y, 0.8), glow = 0
      const near = Math.max(0, (pole - 0.45) / 0.55), core = Math.max(0, (pole - 0.9) / 0.1)
      if (k < (R > 7 ? 0.05 + 0.03 * edge : 0) && edge > 0.3) { c = near * near * (0.5 + 0.35 * warm) > 0.12 + 0.3 * thr(x, y) ? pick(ramp, 0.15 + 0.75 * near * mu, x, y) : n.heat > 0.3 ? C.deep : C.abyss; glow = near * 0.2 }
      const heat = core > 0 ? 0.35 + 0.65 * core : near ** 5 * 0.9; if (heat * (0.55 + 0.25 * warm) > 0.16 + 0.5 * thr(x, y)) { c = pick(ramp, heat * (0.45 + 0.55 * mu), x, y); glow = 0.12 * heat * warm }
      put(fb, x, y, c, 0.03 + glow)
    }
  }
  void m
}
/* Crust plates: the distance to the nearest plate edge at a longitude and latitude. */
let cell = 0, edge = 0
const band8 = (lon: number, lat: number): number => { const a = Math.floor((((lon / TAU) % 1 + 1) % 1) * 31.999), b = Math.floor(lat * 7 + 100); return u(a * 31 + 5, b) }
const seeds: V3[] = Array.from({ length: 26 }, (_, i) => { const z = Math.max(-0.99, Math.min(0.99, 1 - (2 * i + 1) / 26 + 0.16 * (u(90, i) - 0.5))), a = i * 2.39996 + 1.5 * u(91, i), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z] })
function crack(lon: number, lat: number): number { const c = Math.cos(lat), x = c * Math.cos(lon), y = c * Math.sin(lon), z = Math.sin(lat); let a = -2, b = -2, w = 0, w2 = 0; for (let i = 0; i < 26; i++) { const s = seeds[i], d = s[0] * x + s[1] * y + s[2] * z; if (d > a) { b = a; w2 = w; a = d; w = i } else if (d > b) { b = d; w2 = i } } cell = u(92, w); edge = u(93, Math.min(w, w2) * 40 + Math.max(w, w2)); return Math.acos(Math.min(1, b)) - Math.acos(Math.min(1, a)) }
export function drawNeutron(fb: Framebuffer, cx: number, cy: number, n: Neutron): void {
  cx = Math.round(cx); cy = Math.round(cy); if (n.R < 2) { cx += 0; cy += 0 }
  const f = frameOf(n), ph = phase(n), m = magOf(ph), A = f(m), B: V3 = [-A[0], -A[1], -A[2]], o = n.R < 2 ? 0.5 : 0
  for (const near of [false, true]) {
    if (near) ball(fb, cx, cy, n)
    if (n.nebula) nebula(fb, cx + o, cy + o, n, near)
    if (n.ring && n.R >= 2) ring(fb, cx, cy, n, near)
    if (n.loops === 'thin' && n.R >= 2.5) loops(fb, cx, cy, n, near)
    if (n.loops === 'bright') wings(fb, cx + o, cy + o, n, near)
    if (n.beam && n.blur) fan(fb, cx + o, cy + o, n, near)
    if (n.beam && !n.blur) for (const d of [A, B]) if (d[2] > 0 === near) cone(fb, cx + o, cy + o, n, d, n.beam * (near ? 1 : 0.8))
    if (n.R < 2 && near) ball(fb, cx, cy, n)
  }
}
