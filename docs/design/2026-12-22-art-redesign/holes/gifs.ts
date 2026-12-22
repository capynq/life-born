import { Framebuffer } from './src/render/framebuffer'
import { C, PALETTE_RGB } from './src/render/palette'
import { drawHole, T } from './nh'
import { drawNeutron } from './nn'
import { frame } from './view'
import { HOLES, STARS } from './variants'
import { NV } from './t2'
import { text, textW } from './font'
import { writeGif } from './gif'
import { rmSync, mkdirSync, readFileSync } from 'node:fs'
export function word(fb: Framebuffer, s: string, x: number, y: number, c: number): void { const o = new Uint8Array(fb.width * fb.height * 4); text(o, fb.width, fb.height, s, x, y, 1, [255, 255, 255]); for (let i = 0; i < fb.pixels.length; i++) if (o[i * 4 + 3]) fb.pixels[i] = c }
const FPS = 20, N = T * FPS, only = process.argv[2]
const BIG: Record<string, [number, number, number]> = { quiet: [13, 100, 72], sipping: [13, 100, 72], feeding: [13, 100, 72], jets: [11, 100, 72], torn: [11, 100, 72], companion: [10, 126, 82], newborn: [9, 100, 72], pulsar: [9, 100, 72], spunup: [11, 100, 72], magnetar: [10, 100, 72], old: [16, 100, 72] }
function check(path: string, src: Uint8Array[], w: number, h: number, k: number): string {
  const W = w * k, H = h * k, dir = path.replace('.gif', '-raw'); const p = Bun.spawnSync(['/opt/homebrew/bin/ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-fps_mode', 'passthrough', dir]); if (p.exitCode) return 'ffmpeg ' + p.stderr.toString()
  const raw = readFileSync(dir); rmSync(dir); let bad = 0; const got = raw.length / (W * H * 3); for (let f = 0; f < Math.min(got, src.length); f++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = src[f][Math.floor(y / k) * w + Math.floor(x / k)], o = (f * W * H + y * W + x) * 3; if (raw[o] !== PALETTE_RGB[c * 3] || raw[o + 1] !== PALETTE_RGB[c * 3 + 1] || raw[o + 2] !== PALETTE_RGB[c * 3 + 2]) bad++ }
  return `frames ${got}, wrong pixels ${bad}`
}
/* Largest share of the frame that turns bright or dark between two frames, and how often the whole frame swings: the flash test. */
function flash(src: Uint8Array[]): string { const lum = src.map((f) => { let s = 0; for (const c of f) s += (PALETTE_RGB[c * 3] * 0.21 + PALETTE_RGB[c * 3 + 1] * 0.72 + PALETTE_RGB[c * 3 + 2] * 0.07) / 255; return s / f.length }); const lo = Math.min(...lum), hi = Math.max(...lum); let turns = 0, dir = 0, at = lum[0]; for (const v of [...lum, ...lum]) { if (dir >= 0 && v < at - 0.002) { if (dir > 0) turns++; dir = -1; at = v } else if (dir <= 0 && v > at + 0.002) { dir = 1; at = v } else if ((dir > 0 && v > at) || (dir < 0 && v < at)) at = v } return `mean light ${lo.toFixed(4)}..${hi.toFixed(4)}, swings/s ${(turns / 2 / T).toFixed(2)}` }
async function make(name: string, w: number, h: number, k: number, d: (fb: Framebuffer, t: number) => void, stars = true): Promise<void> {
  if (only && !name.includes(only)) return
  const f = (i: number): Uint8Array => frame(w, h, (fb) => d(fb, (i / N) * T), stars).pixels.slice() as Uint8Array
  const src = Array.from({ length: N }, (_, i) => f(i)), end = f(N); let gap = 0; for (let i = 0; i < end.length; i++) if (end[i] !== src[0][i]) gap++
  const step = (a: Uint8Array, b: Uint8Array): number => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n }
  mkdirSync('gifs', { recursive: true }); const out = writeGif(src, w, h, k, 100 / FPS); await Bun.write(`gifs/${name}.gif`, out)
  console.log(name, `${w * k}x${h * k}`, (out.length / 1e6).toFixed(2) + ' MB', 'frame N against 0:', gap, 'last to first step', step(src[N - 1], src[0]), 'typical', step(src[10], src[11]), check(`gifs/${name}.gif`, src, w, h, k), flash(src))
}
const TITLE = C.starYellow
const strip = (fb: Framebuffer, s: string, c: number): void => { for (let y = 158; y < fb.height; y++) for (let x = 0; x < fb.width; x++) fb.pixels[y * fb.width + x] = C.abyss; word(fb, s, Math.round((fb.width - textW(s, 1)) / 2), 161, c) }
for (const v of HOLES) { const [r, x, y] = BIG[v.key]; await make('hole-' + v.key, 200, 171, 3, (fb, t) => { drawHole(fb, x, y, v.make(r, t)); const m = v.key === 'companion'; drawHole(fb, 178, 144, v.make(m ? 1.02 : 2.7, t)); strip(fb, v.name, TITLE) }) }
for (const v of STARS) { const [r, x, y] = BIG[v.key]; await make('neutron-' + v.key, 200, 171, 3, (fb, t) => { drawNeutron(fb, x, y, v.make(r, t)); drawNeutron(fb, 182, 142, v.make(1, t)); strip(fb, v.name, C.ice) }) }
const CW = 120, CH = 92
await make('family', 360, CH * 4, 3, (fb, t) => {
  const cell = (i: number, name: string, d: (f: Framebuffer) => void): void => { const c = frame(CW, CH - 1, (q) => { d(q); for (let i = CW * (CH - 13); i < q.pixels.length; i++) q.pixels[i] = C.abyss }, true), ox = (i % 3) * CW, oy = Math.floor(i / 3) * CH; for (let y = 0; y < CH - 1; y++) for (let x = 0; x < CW - 1; x++) fb.pixels[(oy + y) * 360 + ox + x] = c.pixels[y * CW + x]; word(fb, name, ox + Math.round((CW - textW(name, 1)) / 2), oy + CH - 10, i < 6 ? C.starYellow : C.ice) }
  fb.pixels.fill(C.deep)
  HOLES.forEach((v, i) => cell(i, v.name, (f) => drawHole(f, v.key === 'companion' ? 76 : 59, v.key === 'companion' ? 45 : 38, v.make(({ companion: 6, jets: 7, torn: 7.5, quiet: 11 } as any)[v.key] ?? 9, t))))
  STARS.forEach((v, i) => cell(i + 6, v.name, (f) => drawNeutron(f, 59, 38, v.make(({ newborn: 6, pulsar: 5, spunup: 7, magnetar: 6, old: 14 } as any)[v.key], t))))
  cell(11, 'AGES OLD', (f) => drawNeutron(f, 59, 38, { ...NV[5][1](14), t }))
}, false)
