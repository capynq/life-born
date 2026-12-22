import { finish, newFb, Sheet, todayGlobe, slotOf, LIGHT, DIM, GOLD, INK, type GlobeAsk } from './lib'
import { bake2, level, type More, type Hit } from './bake2'
import { drawWorld2 } from './shade2'
import { NEUTRAL_LOOK } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface/look'
import { applyImpacts } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/surface'
import { CloseGlobe } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/closeGlobe'
import type { Framebuffer } from '/private/tmp/claude-501/s/162941065142/scratchpad/fastage/tree/src/render/framebuffer'
export { NEUTRAL_LOOK }
export const at = (f: number, off = 0): number => Math.PI * 2 * f + Math.PI / 2 + off
export const COL = 180, K = 3
/* f = the turn of the world (0..1 of its day), so both sides show the same face */
export interface Ask extends GlobeAsk { f?: number; more?: More; hits?: (Hit & { now: number })[] }
export function today(fb: Framebuffer, x: number, y: number, a: Ask): void {
  const slot = slotOf(a), time = slot.day * (a.f ?? 0)
  if (a.hits) { (slot as never as { surface: unknown }).surface = applyImpacts(slot.current!, a.hits.map((h) => ({ lat: h.lat, lon: h.lon, radiusCells: h.radiusCells, time: 0 })) as never, a.hits[0].now, 60); const g = new CloseGlobe(); g.settle(slot, a.R); g.draw(fb, x, y, a.R, slot, a.light ?? LIGHT, time); return }
  todayGlobe(fb, x, y, { ...a, time })
}
export function next(fb: Framebuffer, x: number, y: number, a: Ask): void {
  const slot = slotOf(a), f = a.f ?? 0
  drawWorld2(fb, x, y, a.R, level(bake2(a, { ...a.more, hits: a.hits }), a.R), { light: a.light ?? LIGHT, rot: f, axial: slot.tilt, season: slot.orbitSeasonAt(slot.day * f) })
}
export class Pairs { y = 0; s: Sheet
  constructor(h: number, title: string) { this.s = new Sheet(h); this.s.say(title, 24, 22, 5, INK); this.s.say('TODAY', 24, 76, 4, DIM); this.s.say('NEW', 564, 76, 4, GOLD); this.y = 118 }
  label(t: string): void { this.s.say(t, 24, this.y + 8, 3, DIM); this.y += 38 }
  row(asks: Ask[], h: number): void { [today, next].forEach((fn, v) => { const fb = newFb(COL, h); asks.forEach((a, c) => fn(fb, (COL / asks.length) * (c + 0.5), h / 2, a)); this.s.put(finish(fb, K), v * 540, this.y) }); this.y += h * K + 6 }
  async save(name: string): Promise<void> { const t = new Sheet(this.y + 10); t.out.set(this.s.out.subarray(0, t.out.length)); await t.save(name) }
}
