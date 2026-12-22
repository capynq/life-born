import { C, PALETTE_RGB } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { BAYER4 } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/dither'
import type { Framebuffer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/framebuffer'
import { M, MATS } from './mats'
import type { Baked } from './shade2'
/* A world of 2 to 9 px: a 48 x 24 thumbnail of the same bake (material per cell, or cloud), lit from its own star, with its ring as a true ellipse. */
export interface Thumb { cell: Uint8Array; b: Baked; atm: number | null }
const W = 48, H = 24, CL = [C.navy, C.steel, C.haze, C.mist, C.snow, C.white]
export function thumbOf(b: Baked): Thumb {
  const cell = new Uint8Array(W * H), sx = b.W / W, sy = b.H / H
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const n = new Uint16Array(64); let c = 0, k = 0, sum = 0, hot = 0
    for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { const X = Math.floor((x + (u + 0.5) / 8) * sx), Y = Math.floor((y + (v + 0.5) / 8) * sy), m = b.mat[Y * b.W + X]; n[m]++; sum += m; k++; if (m === M.melt || m === M.bright) hot++; if (b.cloud && b.cloud[Math.floor((Y / b.H) * b.ch) * b.cw + Math.floor((X / b.W) * b.cw)] > 128) c++ }
    let best = 0; for (let m = 1; m < 64; m++) if (n[m] > n[best]) best = m
    cell[y * W + x] = b.giant ? Math.round(sum / k) : c > k * 0.6 ? 255 : hot > k * 0.13 ? (hot > k * 0.5 ? M.bright : M.melt) : best }
  return { cell, b, atm: b.atm ? b.atm.day : null }
}
export function drawTiny(fb: Framebuffer, sx: number, sy: number, r: number, t: Thumb, lx: number, ly: number, rot: number): void {
  const { b, cell } = t, n = Math.hypot(lx, ly) || 1, Lx = (lx / n) * 0.9, Ly = (-ly / n) * 0.9, Lz = 0.436, cx = Math.round(sx), cy = Math.round(sy), e = Math.ceil(r)
  const ring = b.ring && r >= 2.5 ? b.ring : null
  if (ring) tinyRing(fb, cx, cy, r, t, false)
  for (let y = cy - e; y <= cy + e; y++) for (let x = cx - e; x <= cx + e; x++) { if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) continue
    const dx = x - cx, dy = y - cy; if (dx * dx + dy * dy > r * r) continue
    const R = r + 0.35, u = dx / R, v = -dy / R, z = Math.sqrt(Math.max(0, 1 - u * u - v * v)), lit = u * Lx + v * Ly + z * Lz
    const qy = v * 0.92 - z * 0.39, qz = v * 0.39 + z * 0.92; let lf = (Math.atan2(qz, u) + Math.PI) / 6.2832 + rot; lf -= Math.floor(lf)
    const m = cell[Math.min(H - 1, ((0.5 - Math.asin(Math.max(-1, Math.min(1, qy))) / Math.PI) * H) | 0) * W + Math.min(W - 1, (lf * W) | 0)]
    const s = lit <= 0 ? 0 : 1 + 4.3 * Math.pow(lit, 0.75) * Math.max(0.85, b.gain ?? 1), by = r < 3.5 ? 0.5 : BAYER4[((y & 3) << 2) | (x & 3)] * 0.7 + 0.15; let q = Math.floor(s); if (s - q > by) q++; if (q > 5) q = 5
    const i = y * fb.width + x
    fb.pixels[i] = m === 255 ? CL[q] : b.giant || q > 0 ? b.ramps[m * 6 + q] : MATS[m].night
    if (m === 255 && q === 0) fb.pixels[i] = C.navy
    if (t.atm !== null && r >= 4 && lit > 0.25 && dx * dx + dy * dy > (r - 0.8) * (r - 0.8) && by < 0.45) fb.pixels[i] = t.atm
    if (b.glow && !b.giant && MATS[m].night === C.lava) { const p = C.lava * 3; for (let c = 0; c < 3; c++) fb.emissive[i * 3 + c] += (PALETTE_RGB[p + c] / 255) * 0.35 } }
  if (b.glow && !b.giant) { const p = C.lava * 3, i = (cy * fb.width + cx) * 3; if (cx > 0 && cy > 0 && cx < fb.width && cy < fb.height) for (let c = 0; c < 3; c++) fb.emissive[i + c] += (PALETTE_RGB[p + c] / 255) * 0.9 }
  if (ring) tinyRing(fb, cx, cy, r, t, true)
}
function tinyRing(fb: Framebuffer, cx: number, cy: number, r: number, t: Thumb, front: boolean): void {
  const g = t.b.ring!, ct = Math.max(0.24, Math.cos(g.spec.tilt)), out = Math.max(r + 2.5, g.spec.outer * r), inn = Math.max(r + 1.2, g.spec.inner * r), e = Math.ceil(out)
  for (let y = cy - e; y <= cy + e; y++) for (let x = cx - e; x <= cx + e; x++) { if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) continue; const u = x - cx, v = (y - cy) / ct, d = Math.hypot(u, v); if (d < inn || d > out || (v >= 0) !== front) continue; if (!front && u * u + (y - cy) ** 2 <= r * r) continue
    const f = (d - inn) / (out - inn), q = Math.min(255, Math.floor(f * 255)); let a = 0; for (let k = -30; k <= 30; k += 6) a += g.density[Math.max(0, Math.min(255, q + k))]; a /= 11
    if (a > 0.3) fb.pixels[y * fb.width + x] = a > 0.52 ? g.ink[q] : g.dark[q] }
}
