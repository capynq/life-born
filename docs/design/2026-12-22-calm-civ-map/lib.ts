import { readFileSync } from 'node:fs'
import { Framebuffer } from './src/render/framebuffer'
import { Bloom } from './src/render/bloom'
import { composeRGBA } from './src/render/compose'
import { encodePNG } from './src/render/png'
import { C, RAMP } from './src/render/palette'
import { CloudLayer } from './src/render/cloudLayer'
import { readUniverseFile } from './src/save/universeFile'
import { text, textW } from './font'

export interface Panel { rgba: Uint8Array; w: number; h: number; labels?: { text: string; x: number; y: number }[] }
export function finish(fb: Framebuffer, k: number, clouds: CloudLayer | null = null, dim = 1, cloudDim = dim): Panel {
  const b = new Bloom(4)
  b.process(fb, dim)
  if (clouds !== null && cloudDim < 1) for (const a of [clouds.rgba, clouds.shade, clouds.backdrop, clouds.spot]) if (a) for (let i = 3; i < a.length; i += 4) a[i] *= cloudDim
  const rgba = composeRGBA(fb, b, k, clouds)
  if (clouds !== null && clouds.hasBackdrop) screenPlane(rgba, fb.width * k, fb.height * k, clouds.backdrop, clouds.width, clouds.height, k)
  if (clouds !== null && clouds.hasSpot) screenPlane(rgba, fb.width * k, fb.height * k, clouds.spot, clouds.spotWidth, clouds.spotHeight, k)
  return { rgba, w: fb.width * k, h: fb.height * k }
}
/* The page screens these two planes in the canvas; composeRGBA leaves them out. */
function screenPlane(out: Uint8Array, W: number, H: number, src: Uint8ClampedArray, w: number, h: number, _k: number): void {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = Math.min(w - 1, Math.max(0, ((x + 0.5) / W) * w - 0.5)), fy = Math.min(h - 1, Math.max(0, ((y + 0.5) / H) * h - 0.5)), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), a = fx - x0, b = fy - y0, o = (y * W + x) * 4
    const at = (i: number, j: number, c: number): number => { const q = (j * w + i) * 4; return (src[q + c] * src[q + 3]) / 255 }
    for (let c = 0; c < 3; c++) { const v = (at(x0, y0, c) * (1 - a) + at(x1, y0, c) * a) * (1 - b) + (at(x0, y1, c) * (1 - a) + at(x1, y1, c) * a) * b; out[o + c] = 255 - ((255 - out[o + c]) * (255 - v)) / 255 }
  }
}
export const W = 1080
export const BG = [11, 14, 26] as const, INK = [244, 246, 255] as const, DIM = [139, 155, 180] as const, GOLD = [255, 210, 122] as const
export type RGB3 = readonly [number, number, number]
export class Sheet {
  out: Uint8Array
  constructor(readonly h: number, readonly w = W) { this.out = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) this.out.set([...BG, 255], i * 4) }
  put(p: Panel, x: number, y: number): void {
    const cw = Math.min(p.w, this.w - x)
    for (let r = 0; r < p.h && y + r < this.h; r++) this.out.set(p.rgba.subarray(r * p.w * 4, (r * p.w + cw) * 4), ((y + r) * this.w + x) * 4)
  }
  rect(x: number, y: number, w: number, h: number, rgb: RGB3): void { for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (r >= 0 && c >= 0 && r < this.h && c < this.w) this.out.set([...rgb, 255], (r * this.w + c) * 4) }
  say(s: string, x: number, y: number, k: number, rgb: RGB3 = INK): void { text(this.out, this.w, this.h, s, x, y, k, rgb) }
  mid(s: string, x: number, w: number, y: number, k: number, rgb: RGB3 = INK): void { this.say(s, x + (w - textW(s, k)) / 2, y, k, rgb) }
  async save(name: string): Promise<void> { await Bun.write(new URL(name, import.meta.url).pathname, encodePNG(this.w, this.h, this.out)); console.log(name, this.w, this.h) }
}
const S = '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/'
export interface SaveView { count: number; kind: ArrayLike<number>; x: Float64Array; y: Float64Array; radius: Float64Array; mass: Float64Array; id: Float64Array; flags: ArrayLike<number>; age: Float64Array; life: Float64Array; rot: Float64Array; rotAge: Float64Array; sysId?: Float64Array; time: number; seed: number; raw: any }
export async function loadView(name: string): Promise<SaveView> {
  const rec: any = await readUniverseFile(new Uint8Array(readFileSync(S + name + '.lifeborn')))
  const b = rec.snapshot.bodies, a = b.arrays
  const fuel = rec.snapshot.components.stellarFuel
  const life = new Float64Array(b.count)
  const map: Map<number, number> = fuel instanceof Map ? fuel : new Map(Array.isArray(fuel) ? fuel : Array.isArray(fuel?.entries) ? fuel.entries : [])
  for (let i = 0; i < b.count; i++) { const v: any = map.get(a.id[i]); life[i] = typeof v === 'number' ? v : v?.fuel ?? 0 }
  return { count: b.count, kind: a.kind, x: a.x, y: a.y, radius: a.radius, mass: a.mass, id: Float64Array.from(a.id), flags: a.flags, age: a.age, life, rot: a.rot, rotAge: a.rotAge, time: rec.snapshot.time, seed: rec.seed, raw: rec }
}
export { C, RAMP, Framebuffer, CloudLayer }
export function crop(p: Panel, k: number, x: number, y: number, w: number, h: number): Panel {
  const out = new Uint8Array(w * h * k * k * 4)
  for (let r = 0; r < h * k; r++) out.set(p.rgba.subarray(((y * k + r) * p.w + x * k) * 4, ((y * k + r) * p.w + (x + w) * k) * 4), r * w * k * 4)
  return { rgba: out, w: w * k, h: h * k }
}
