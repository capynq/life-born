import type { Panel } from './lib'
import { shot, Kind } from './game'
import { systemOfStar } from './src/systems/seed'
import { bakeBelt, drawNewBelt, drawNewOrbit, drawNewComet } from './nsystem'
import { blit, glow, sizeOf, starStamp } from './nstar'
import { drawCometHead } from './src/render/cometHead'
import { starTone } from './src/render/stars'
import { RAMP } from './src/render/palette'
export interface SysOpt { id: number; m: number; zoom: number; w: number; h: number; seed: number; comet?: [number, number, number, number]; k?: number }
const tailOf = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y); return [x / l, y / l] }
export function sysPanel(o: SysOpt, fresh: boolean): Panel {
  return shot([{ kind: Kind.Star, mass: o.m, id: o.id, sys: true, life: 0.4, age: 500 }], { zoom: o.zoom, w: o.w, h: o.h, seed: o.seed, k: o.k, after: (fb: any) => {
    const cx = 240, cy = 150
    if (fresh) {
      const spec = systemOfStar(o.seed, o.id)
      for (const p of spec.planets) drawNewOrbit(fb, cx, cy, o.zoom, p, 40)
      spec.belts.forEach((b, i) => drawNewBelt(fb, cx, cy, o.zoom, bakeBelt(o.id * 7 + i, b), b.kind === 'kuiper', 40))
      for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (Math.hypot(x, y) < 6.5) fb.pixels[(cy + y) * 480 + cx + x] = 0
      const r = sizeOf(o.m); glow(fb, cx, cy, 10 + 3 * r, RAMP.star[Math.round(starTone(o.m) * 6)], 0.5); blit(fb, cx, cy, starStamp(o.m, r, o.id, 1, 0))
    }
    if (o.comet) { const [x, y, tier, au] = o.comet, [tx, ty] = tailOf(x, y); if (fresh) drawNewComet(fb, cx + x, cy + y, tier, Math.min(1, Math.max(0.05, (5 / au - 1) / 6.1)), tx, ty); else drawCometHead(fb, cx + x, cy + y, tier, au, tx, ty, 1) }
  } })
}
if (import.meta.main) {
  const { Sheet, loadView } = await import('./lib'); const v = await loadView('settled-war'); const s = new Sheet(2460)
  const a = { id: 23807, m: 10.5, zoom: 110, w: 360, h: 270, seed: v.seed, comet: [-46, 58, 3, 0.9] as [number, number, number, number] }, b = { id: 32253, m: 5, zoom: 163, w: 360, h: 220, seed: v.seed, comet: [-90, -30, 4, 1.6] as [number, number, number, number] }
  console.log(JSON.stringify(systemOfStar(v.seed, a.id).belts), JSON.stringify(systemOfStar(v.seed, b.id).belts))
  s.put(sysPanel(a, true), 0, 0); s.put(sysPanel(b, true), 0, 816); s.put(sysPanel(b, false), 0, 1482); await s.save('t-sys.png')
}
