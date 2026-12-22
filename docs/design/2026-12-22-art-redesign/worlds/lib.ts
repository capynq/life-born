import { encodePNG } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/png'
import { Framebuffer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/framebuffer'
import { Bloom } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/bloom'
import { composeRGBA } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/compose'
import { C } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/palette'
import { CloseGlobe, type CloseDrawOptions } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import { PortraitSurface } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/surfaceSlot'
import { representativeTempK, samplePlanet, planetSeed } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface'
import { NEUTRAL_LOOK, type PlanetLook } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import type { PlanetClass, PlanetSpec } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/systems/types'
import { text, textW } from './font'

export const BG = [11, 14, 26] as const, INK = [244, 246, 255] as const, DIM = [139, 155, 180] as const, GOLD = [255, 210, 122] as const
export type Rgb3 = readonly [number, number, number]
export interface Panel { rgba: Uint8Array; w: number; h: number }
export class Sheet {
  out: Uint8Array
  constructor(readonly h: number, readonly w = 1080) { this.out = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) this.out.set([...BG, 255], i * 4) }
  put(p: Panel, x: number, y: number): void { for (let r = 0; r < p.h; r++) if (y + r < this.h) this.out.set(p.rgba.subarray(r * p.w * 4, (r * p.w + Math.min(p.w, this.w - x)) * 4), ((y + r) * this.w + x) * 4) }
  say(s: string, x: number, y: number, k: number, rgb: Rgb3 = INK): void { text(this.out, this.w, this.h, s, x, y, k, rgb) }
  mid(s: string, x: number, w: number, y: number, k: number, rgb: Rgb3 = INK): void { this.say(s, x + (w - textW(s, k)) / 2, y, k, rgb) }
  async save(name: string): Promise<void> { await Bun.write(name, encodePNG(this.w, this.h, this.out)); console.log(name, this.w, this.h) }
}
export function finish(fb: Framebuffer, k: number): Panel {
  const b = new Bloom(4)
  b.process(fb)
  return { rgba: composeRGBA(fb, b, k), w: fb.width * k, h: fb.height * k }
}
export function newFb(w: number, h: number): Framebuffer { const fb = new Framebuffer(w, h); fb.clear(C.void); return fb }
export const LIGHT = { x: -0.8, y: -0.6 }
export interface GlobeAsk { cls: PlanetClass; seed: number; R: number; light?: { x: number; y: number }; time?: number; tempK?: number; look?: PlanetLook; name?: string; spec?: Partial<PlanetSpec>; opts?: CloseDrawOptions }
export function slotOf(a: GlobeAsk): PortraitSurface {
  const spec = { ...samplePlanet(a.cls, planetSeed(a.seed, 0)), ...(a.name ? { name: a.name } : {}), ...a.spec }
  const slot = new PortraitSurface()
  slot.select(spec, a.cls, a.seed, 0, a.tempK ?? representativeTempK(a.cls), 0.1, undefined, a.look ?? NEUTRAL_LOOK)
  return slot
}
export function todayGlobe(fb: Framebuffer, cx: number, cy: number, a: GlobeAsk): void {
  const slot = slotOf(a)
  const g = new CloseGlobe()
  g.settle(slot, a.R, a.opts)
  g.draw(fb, cx, cy, a.R, slot, a.light ?? LIGHT, a.time ?? 40, a.opts)
}
