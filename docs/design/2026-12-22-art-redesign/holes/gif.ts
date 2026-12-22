/* A GIF writer with the game's own palette as its one table: no colour is ever changed. Unchanged pixels are left transparent. */
import { PALETTE_RGB, PALETTE_SIZE } from './src/render/palette'
const CLEAR = 63
function lzw(px: Uint8Array): Uint8Array {
  const out: number[] = []; let acc = 0, bits = 0, size = 7, next = 66; const clear = 64, end = 65; let dict = new Int32Array(4096 * 64).fill(-1)
  const emit = (c: number): void => { acc |= c << bits; bits += size; while (bits >= 8) { out.push(acc & 255); acc >>>= 8; bits -= 8 } }
  emit(clear); let cur = px[0]
  for (let i = 1; i < px.length; i++) { const k = px[i], at = cur * 64 + k, hit = dict[at]; if (hit >= 0) { cur = hit; continue } emit(cur); if (next < 4096) { dict[at] = next++; if (next - 1 === 1 << size && size < 12) size++ } else { emit(clear); dict.fill(-1); size = 7; next = 66 } cur = k }
  emit(cur); emit(end); if (bits > 0) out.push(acc & 255); return Uint8Array.from(out)
}
export function writeGif(frames: Uint8Array[], w: number, h: number, k: number, cs: number): Uint8Array {
  const W = w * k, H = h * k, parts: Uint8Array[] = [], b = (...v: number[]): void => { parts.push(Uint8Array.from(v)) }, s16 = (v: number): [number, number] => [v & 255, v >> 8]
  parts.push(new TextEncoder().encode('GIF89a')); b(...s16(W), ...s16(H), 0xf5, 0, 0); const pal = new Uint8Array(192); pal.set(PALETTE_RGB.subarray(0, PALETTE_SIZE * 3)); parts.push(pal)
  parts.push(Uint8Array.from([0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0]))
  let last: Uint8Array | null = null
  for (const f of frames) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1
    if (last === null) { x0 = 0; x1 = w - 1; y0 = 0; y1 = h - 1 } else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f[y * w + x] !== last[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    if (x1 < 0) { x0 = x1 = y0 = y1 = 0 }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, px = new Uint8Array(bw * k * bh * k)
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const o = (y + y0) * w + x + x0, c = last !== null && last[o] === f[o] ? CLEAR : f[o]; for (let a = 0; a < k; a++) px.fill(c, (y * k + a) * bw * k + x * k, (y * k + a) * bw * k + (x + 1) * k) }
    b(0x21, 0xf9, 4, last === null ? 4 : 5, ...s16(cs), CLEAR, 0); b(0x2c, ...s16(x0 * k), ...s16(y0 * k), ...s16(bw * k), ...s16(bh * k), 0, 6)
    const d = lzw(px); for (let i = 0; i < d.length; i += 255) { const p = d.subarray(i, i + 255); b(p.length); parts.push(p) } b(0); last = f
  }
  b(0x3b); return Buffer.concat(parts)
}
