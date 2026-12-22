/* The wash ground as the game would build it: labels held on a world-fixed pixel lattice, settled again on a slow beat, slid with the camera between beats, painted through one lookup table. */
import { CivLayer } from './src/app/civLayer'; import { build, get, type V } from './civ'; import { SceneRenderer } from './src/render/scene'; import { PALETTE_SIZE } from './src/render/palette'
import { glass, inks, MAP_INK, nightOf, C } from './ink'
import { heldOf, lanesOf, lights, tails, threads, topMarks, trunks, type Held } from './dirs'
import { reachA } from './mapA'
export const PAD = 24
export class Ground {
  readonly W: number; readonly H: number; own: Int16Array; dist: Int32Array; code: Uint8Array; ox = 0; oy = 0; table = new Uint8Array(256 * 256); keys = new Map<number, number>(); n = 1; discs = new Map<number, { dy: Int16Array; half: Int16Array }>(); box = [0, 0, 0, 0]
  constructor(readonly w: number, readonly h: number) { this.W = w + 2 * PAD; this.H = h + 2 * PAD; this.own = new Int16Array(this.W * this.H); this.dist = new Int32Array(this.W * this.H); this.code = new Uint8Array(this.W * this.H); for (let c = 0; c < 256; c++) this.table[c] = c }
  row(key: number, f: (u: number) => number): number { let r = this.keys.get(key); if (r === undefined) { r = this.n++; this.keys.set(key, r); for (let u = 0; u < 256; u++) this.table[r * 256 + u] = f(u) } return r }
  settle(held: readonly Held[], reach: number, camX: number, camY: number, q = 1): void {
    const { W, H, own, dist, code } = this, D = this.dist; own.fill(-1); D.fill(1 << 30); void dist; code.fill(0); this.ox = Math.round(camX); this.oy = Math.round(camY); 
    const N = held.length, wash = new Uint8Array(N), edge = new Uint8Array(N), rim = new Uint8Array(N), lead = new Int32Array(N); let bx0 = W, by0 = H, bx1 = 0, by1 = 0
    for (let k = 0; k < N; k++) {
      const s = held[k], R = Math.max(s.core + 2, reach + (s.plate > 0 ? s.plate * 0.6 : 0)), n = Math.ceil(R), rr = (R + 0.3) ** 2, X = Math.round((s.x - camX) / q) * q + this.ox + PAD, Y = Math.round((s.y - camY) / q) * q + this.oy + PAD, y0 = Math.max(1, Y - n), y1 = Math.min(H - 2, Y + n)
      const i = inks(s.hue, s.tone), kk = s.hue * 8 + s.tone; wash[k] = this.row(kk, (u) => { const g = glass(u, i); return s.war && s.rebel && g === i.wash ? i.tint : g }); rim[k] = i.rim < 0 ? 0 : this.row(2000 + kk, () => i.rim); edge[k] = this.row(1000 + kk, () => i.coast); lead[k] = s.civ
      for (let y = y0; y <= y1; y++) { const dy = y - Y, m = Math.floor(Math.sqrt(Math.max(0, rr - dy * dy))), x0 = Math.max(1, X - m), x1 = Math.min(W - 2, X + m), o = y * W; for (let x = x0; x <= x1; x++) { const dx = x - X, d = dx * dx + dy * dy, j = o + x; if (d < D[j]) { D[j] = d; own[j] = k } } }
      if (y0 < by0) by0 = y0; if (y1 > by1) by1 = y1; if (X - n < bx0) bx0 = Math.max(1, X - n); if (X + n > bx1) bx1 = Math.min(W - 2, X + n)
    }
    const dark = this.row(9999, () => C.void)
    for (let y = by0; y <= by1; y++) { const o = y * W; for (let x = bx0; x <= bx1; x++) { const j = o + x, k = own[j]; if (k < 0) continue; const l = own[j - 1], r = own[j + 1], u = own[j - W], d = own[j + W]
      if (l === k && r === k && u === k && d === k) { code[j] = wash[k]; continue }
      if (l < 0 || r < 0 || u < 0 || d < 0) { code[j] = edge[k]; continue }
      const near = lead[r] !== lead[k] || lead[l] !== lead[k] || lead[u] !== lead[k] || lead[d] !== lead[k]
      code[j] = (held[r].hue === held[k].hue && held[r].tone === held[k].tone && lead[r] !== lead[k]) || (held[d].hue === held[k].hue && held[d].tone === held[k].tone && lead[d] !== lead[k]) ? dark : near && rim[k] !== 0 ? rim[k] : wash[k] } }
    this.box = [bx0, by0, bx1, by1]
  }
  paint(P: Uint8Array, camX: number, camY: number): void {
    const { W, w, h, code, table } = this, sx = Math.round(camX) - this.ox, sy = Math.round(camY) - this.oy, x0 = Math.max(0, this.box[0] - PAD + sx), x1 = Math.min(w - 1, this.box[2] - PAD + sx), y0 = Math.max(0, this.box[1] - PAD + sy), y1 = Math.min(h - 1, this.box[3] - PAD + sy)
    for (let y = y0; y <= y1; y++) { let i = y * w + x0, j = (y + PAD - sy) * W + x0 + PAD - sx; for (let x = x0; x <= x1; x++, i++, j++) { const c = code[j]; if (c !== 0) P[i] = table[c * 256 + P[i]] } }
  }
}
export function step(fb: any, held: readonly Held[], T: ArrayLike<number>, mask: Uint8Array): void {
  const P = fb.pixels, w = fb.width, h = fb.height; mask.fill(0)
  for (const s of held) { const R = s.core + 1, X = Math.round(s.x), Y = Math.round(s.y), n = Math.ceil(R), rr = R * R + 0.5; for (let y = Math.max(0, Y - n); y <= Math.min(h - 1, Y + n); y++) { const m = Math.floor(Math.sqrt(Math.max(0, rr - (y - Y) ** 2))); mask.fill(1, y * w + Math.max(0, X - m), y * w + Math.min(w - 1, X + m) + 1) } }
  const night = new Uint8Array(256); for (let c = 0; c < 256; c++) night[c] = c < PALETTE_SIZE ? T[c] : c
  for (let i = 0; i < P.length; i++) if (mask[i] === 0) P[i] = night[P[i]]
}
void MAP_INK
