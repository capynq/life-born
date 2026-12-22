/* Redesign D: the space between the planets. */
import { Framebuffer } from './src/render/framebuffer'
import { bayer } from './src/render/dither'
import { C } from './src/render/palette'
import { hash32 } from './src/sim/rng'
import { drawnOrbitRadius } from './src/systems/drawn'
import { WORLD_PER_X } from './src/systems/constants'
import { planetAnchorInto } from './src/render/planetGeometry'
const U = 1 / 4294967296, TAU = 6.283185
const h = (a: number, b: number): number => hash32(a, b) * U
const back = new Set<number>([C.void, C.deep, C.navy, C.indigo, C.taiga])
/* Only ground is painted: a planet, a ring, a star or a craft in front keeps its pixels. */
function under(fb: Framebuffer, x: number, y: number, c: number): void { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) return; const o = y * fb.width + x; if (back.has(fb.pixels[o])) fb.pixels[o] = c }
export interface Rock { r: number; a: number; c: number; size: number; bright: number }
/* Rocks gather in families and leave gaps, so no two belts look alike; the count in the data sets how full a belt is. */
export function bakeBelt(seed: number, belt: { kind: string; x0: number; x1: number; count: number }): Rock[] {
  const icy = belt.kind === 'kuiper', n = Math.round(belt.count * (icy ? 7 : 11)), gap = [0.3 + 0.12 * h(seed, 1), 0.66 + 0.12 * h(seed, 2)], out: Rock[] = []
  const fam = Array.from({ length: icy ? 3 : 5 }, (_, i) => ({ a: h(seed, 10 + i) * TAU, r: h(seed, 20 + i), w: 0.12 + 0.35 * h(seed, 30 + i) }))
  for (let i = 0; i < n; i++) {
    const inFam = h(seed, 5000 + i) < 0.36, f = fam[i % fam.length]
    let q = inFam ? f.r + (h(seed, 1000 + i) + h(seed, 1500 + i) - 1) * 0.2 : (h(seed, 1000 + i) + h(seed, 1500 + i)) / 2
    q = Math.min(1, Math.max(0, q))
    if (!icy && gap.some((g) => Math.abs(q - g) < 0.035)) continue
    const a = inFam ? f.a + (h(seed, 2000 + i) + h(seed, 2500 + i) - 1) * f.w * 2 : h(seed, 2000 + i) * TAU
    const big = h(seed, 3000 + i)
    out.push({ r: belt.x0 + (belt.x1 - belt.x0) * q, a, c: h(seed, 4000 + i), size: big > 0.985 ? 3 : big > 0.93 ? 2 : 1, bright: h(seed, 6000 + i) })
  }
  return out
}
export function drawNewBelt(fb: Framebuffer, cx: number, cy: number, ppw: number, rocks: Rock[], icy: boolean, t: number): void {
  for (const q of rocks) {
    const a = q.a + t * 0.02 / Math.pow(q.r, 1.5), R = drawnOrbitRadius(q.r) * ppw, ca = Math.cos(a), sa = Math.sin(a), x = Math.round(cx + ca * R), y = Math.round(cy + sa * R)
    const lit = icy ? C.steel : C.rock, mid = icy ? C.indigo : C.darkRock, dark = icy ? C.navy : C.crust
    if (q.size === 1) { under(fb, x, y, q.bright > 0.86 ? lit : q.bright > 0.34 ? mid : dark); continue }
    /* The bigger ones are lit on the side of the star. */
    const n = q.size
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (n === 3 && (i !== 1) && (j !== 1) && h(q.c * 1e6 | 0, i * 3 + j) > 0.4) continue; const s = -((i - (n - 1) / 2) * ca + (j - (n - 1) / 2) * sa); under(fb, x + i, y + j, s > 0.3 ? (icy ? C.steel : C.rockyDust) : s > -0.4 ? (icy ? C.indigo : lit) : mid) }
  }
}
/* An orbit is a quiet line that brightens behind its planet: it says where the planet came from and how fast it goes. */
export function drawNewOrbit(fb: Framebuffer, cx: number, cy: number, ppw: number, p: any, t: number): void {
  const a = p.x * WORLD_PER_X, b = a * Math.sqrt(1 - p.e * p.e), cw = Math.cos(p.omega), sw = Math.sin(p.omega), ext = drawnOrbitRadius(a * (1 + p.e)) * ppw, n = Math.min(1600, Math.ceil(TAU * ext)), at = { x: 0, y: 0 }
  planetAnchorInto(at as never, cx, cy, ppw, p, t); const now = Math.atan2(at.y - cy, at.x - cx), nxt = { x: 0, y: 0 }; planetAnchorInto(nxt as never, cx, cy, ppw, p, t + 0.02)
  const dir = Math.sign((at.x - cx) * (nxt.y - cy) - (at.y - cy) * (nxt.x - cx)) || 1, trail = Math.min(2.4, 1.5 / Math.sqrt(p.x) + 0.35)
  for (let k = 0; k < n; k++) {
    const E = (TAU * k) / n, px = a * (Math.cos(E) - p.e), py = b * Math.sin(E), dx = px * cw - py * sw, dy = px * sw + py * cw, len = Math.hypot(px, py), s = (drawnOrbitRadius(len / WORLD_PER_X) / len) * ppw, x = Math.round(cx + dx * s), y = Math.round(cy + dy * s)
    let behind = (now - Math.atan2(dy, dx)) * dir; behind = ((behind % TAU) + TAU) % TAU
    const q = 1 - behind / trail
    if (q > 0) under(fb, x, y, q > 0.86 ? C.steel : q > 0.35 || q > bayer(x, y) ? C.indigo : C.navy)
    else if ((k & 1) === 0) under(fb, x, y, C.navy)
  }
}
/* A comet: a straight blue gas tail and a broad, bent dust tail; both grow as it wakes. */
export function drawNewComet(fb: Framebuffer, x: number, y: number, tier: number, wake: number, tx: number, ty: number): void {
  const giant = tier >= 4, L = 5 + Math.pow(wake, 0.6) * (giant ? 44 : 30), hx = Math.round(x), hy = Math.round(y)
  for (let j = 1; j <= L * 0.8; j += 0.5) { const q = j / (L * 0.8), w = 0.6 + q * (giant ? 7 : 5) * (0.35 + wake), bend = q * q * L * 0.3; for (let s = -w; s <= w; s += 0.6) { const px = Math.round(hx + tx * j - ty * (s + bend)), py = Math.round(hy + ty * j + tx * (s + bend)); if ((1 - q) * (1 - 0.6 * Math.abs(s) / w) * (0.35 + 0.65 * wake) > bayer(px, py)) under(fb, px, py, q < 0.25 ? C.sand : q < 0.6 ? C.rockyDust : C.rock) } }
  for (let j = 1; j <= L; j += 0.5) { const q = j / L; for (const s of q < 0.5 ? [0, 0.8] : [0]) { const k = Math.sin(j * 0.7) * q * 0.8; const px = Math.round(hx + tx * j - ty * (s + k)), py = Math.round(hy + ty * j + tx * (s + k)); if (1.15 - q > bayer(px, py)) fb.set(px, py, q < 0.2 ? C.ice : q < 0.55 ? C.cyan : C.teal) } }
  const r = 1 + (wake > 0.25 ? 1 : 0) + (giant ? 1 : 0)
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.2) fb.set(hx + i, hy + j, d < 0.5 ? C.white : d <= 1 ? (giant ? C.starPale : C.ice) : giant ? C.sand : C.cyan) }
  fb.emit(hx, hy, C.ice, 0.8 * (0.3 + wake)); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) fb.emit(hx + i, hy + j, C.ice, 0.4 * wake)
}
