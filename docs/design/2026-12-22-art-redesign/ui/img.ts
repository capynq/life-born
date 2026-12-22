import { inflateSync } from 'node:zlib'
import { readFileSync, writeFileSync } from 'node:fs'
import { encodePNG } from '../../fastage/tree/src/render/png'
import { text, textW } from '../../swarm-look/font'
export type RGB = readonly [number, number, number]
export class Img {
  d: Uint8Array
  constructor(readonly w: number, readonly h: number, bg: RGB = [11, 14, 26]) { this.d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) { this.d[i*4]=bg[0]; this.d[i*4+1]=bg[1]; this.d[i*4+2]=bg[2]; this.d[i*4+3]=255 } }
  static load(f: string): Img {
    const b = readFileSync(f); let o = 8, w = 0, h = 0, ct = 0; const parts: Buffer[] = []
    while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); ct = b[o + 17] } else if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += n + 12 }
    const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(parts)), s = w * bpp, im = new Img(w, h); const prev = new Uint8Array(s), cur = new Uint8Array(s)
    for (let y = 0; y < h; y++) { const f0 = raw[y * (s + 1)]
      for (let x = 0; x < s; x++) { const v = raw[y * (s + 1) + 1 + x], a = x >= bpp ? cur[x - bpp] : 0, u = prev[x], c = x >= bpp ? prev[x - bpp] : 0; let p = 0
        if (f0 === 1) p = a; else if (f0 === 2) p = u; else if (f0 === 3) p = (a + u) >> 1; else if (f0 === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c }
        cur[x] = v + p }
      for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) im.d[(y * w + x) * 4 + c] = cur[x * bpp + c]
      prev.set(cur) }
    return im
  }
  px(x: number, y: number, c: RGB, a = 1): void { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const o = (y * this.w + x) * 4; for (let k = 0; k < 3; k++) this.d[o + k] = Math.round(c[k] * a + this.d[o + k] * (1 - a)) }
  rect(x: number, y: number, w: number, h: number, c: RGB): void { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.px(i, j, c) }
  frame(x: number, y: number, w: number, h: number, c: RGB, t = 2): void { this.rect(x, y, w, t, c); this.rect(x, y + h - t, w, t, c); this.rect(x, y, t, h, c); this.rect(x + w - t, y, t, h, c) }
  /* blit crop of src scaled k with alpha */
  put(s: { w: number; h: number; d: Uint8Array | Uint8ClampedArray }, x: number, y: number, k = 1, sx = 0, sy = 0, sw = s.w, sh = s.h): void {
    for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) { const X = sx + i, Y = sy + j; if (X < 0 || Y < 0 || X >= s.w || Y >= s.h) continue; const o = (Y * s.w + X) * 4, a = s.d[o + 3] / 255; if (a > 0) for (let b = 0; b < k; b++) for (let c = 0; c < k; c++) this.px(x + i * k + c, y + j * k + b, [s.d[o], s.d[o + 1], s.d[o + 2]], a) }
  }
  half(): Img { const r = new Img(this.w >> 1, this.h >> 1); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) for (let c = 0; c < 3; c++) r.d[(y * r.w + x) * 4 + c] = (this.d[(2 * y * this.w + 2 * x) * 4 + c] + this.d[(2 * y * this.w + 2 * x + 1) * 4 + c] + this.d[((2 * y + 1) * this.w + 2 * x) * 4 + c] + this.d[((2 * y + 1) * this.w + 2 * x + 1) * 4 + c]) >> 2; return r }
  resize(w: number): Img { const h = Math.round(this.h * w / this.w), r = new Img(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const x0 = Math.floor(x * this.w / w), x1 = Math.max(x0 + 1, Math.floor((x + 1) * this.w / w)), y0 = Math.floor(y * this.h / h), y1 = Math.max(y0 + 1, Math.floor((y + 1) * this.h / h)); for (let c = 0; c < 3; c++) { let t = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) t += this.d[(j * this.w + i) * 4 + c]; r.d[(y * w + x) * 4 + c] = t / ((x1 - x0) * (y1 - y0)) } } return r }
  say(s: string, x: number, y: number, k = 3, c: RGB = [244, 246, 255]): void { text(this.d, this.w, this.h, s, x, y, k, c) }
  mid(s: string, x: number, w: number, y: number, k = 3, c: RGB = [244, 246, 255]): void { this.say(s, Math.round(x + (w - textW(s, k)) / 2), y, k, c) }
  save(f: string): void { writeFileSync(f, encodePNG(this.w, this.h, this.d)); console.log(f, this.w, this.h) }
}
