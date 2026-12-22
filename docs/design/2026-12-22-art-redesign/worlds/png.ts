import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
export function readPng(f: string): { rgba: Uint8Array; w: number; h: number } {
  const b = readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20), ch = b[25] === 6 ? 4 : 3, parts: Buffer[] = []
  for (let p = 8; p < b.length;) { const n = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8); if (t === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + n)); p += n + 12 }
  const d = inflateSync(Buffer.concat(parts)), st = w * ch, o = new Uint8Array(st * h), rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) { const f0 = d[y * (st + 1)]; for (let x = 0; x < st; x++) { const v = d[y * (st + 1) + 1 + x], a = x >= ch ? o[y * st + x - ch] : 0, u = y ? o[(y - 1) * st + x] : 0, c = x >= ch && y ? o[(y - 1) * st + x - ch] : 0; const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); o[y * st + x] = v + (f0 === 1 ? a : f0 === 2 ? u : f0 === 3 ? (a + u) >> 1 : f0 === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? u : c) : 0) } }
  for (let i = 0; i < w * h; i++) { rgba.set(o.subarray(i * ch, i * ch + 3), i * 4); rgba[i * 4 + 3] = 255 }
  return { rgba, w, h }
}
export function crop(p: { rgba: Uint8Array; w: number; h: number }, x: number, y: number, w: number, h: number, k = 1) { const o = new Uint8Array(w * k * h * k * 4); for (let v = 0; v < h * k; v++) for (let u = 0; u < w * k; u++) { const i = ((y + (v / k | 0)) * p.w + x + (u / k | 0)) * 4; o.set(p.rgba.subarray(i, i + 4), (v * w * k + u) * 4) } return { rgba: o, w: w * k, h: h * k } }
