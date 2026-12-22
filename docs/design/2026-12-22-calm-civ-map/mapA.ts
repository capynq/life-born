/* A. STAINED GLASS: every point of settled ground takes the dark wash of the people whose star is nearest, so stars held side by side run into one region and mixed stars into a quiet mosaic; one thin coast round it all. */
import { C, glass, inks, MAP_INK } from './ink'
import { dimOf, heldOf, lamp, nearest, restOf, shown, sm, stepBack, topMarks, traffic, type Opt } from './dirs'
import type { Built, Hooks, V } from './civ'
export const reachA = (zoom: number): number => Math.min(18, Math.max(3, 14 * zoom)) * sm(0.05, 0.16, zoom)
export function mapA(o: V, opt: Opt = {}): Hooks {
  let held: ReturnType<typeof heldOf> = []; const sel = opt.sel ?? -1, on = (c: number): boolean => sel < 0 || c === sel, plain = opt.plain === true
  return {
    under: (s, b: Built) => {
      const fb = s.fb, w = fb.width; held = heldOf(b, o, opt.shareOf); const seen = held.filter((q) => shown(q, o.zoom)); const f = 1 - b.system, reach = reachA(o.zoom) * f
      if (reach > 0.5) {
        const N = nearest(fb, seen, () => reach, restOf(b, o)), P = fb.pixels
        for (let i = 0; i < N.length; i++) { const k = N[i]; if (k < 0) continue; const q = seen[k], c = inks(q.hue, q.tone), x = i % w
          let coast = false, twin = false, meets = false
          for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i + w < N.length ? i + w : -1]) { if (j < 0) continue; if (N[j] < 0) coast = true; else if (N[j] !== k) { const p = seen[N[j]]; if (p.civ !== q.civ) { meets = true; if (p.hue === q.hue && p.tone === q.tone && j > i) twin = true } else if (q.war && p.rebel !== q.rebel && j > i) twin = true } }
          if (plain) { if (coast) P[i] = c.shade; continue }
          if (!on(q.civ)) { if (coast) P[i] = C.navy; else if (P[i] <= C.navy) P[i] = MAP_INK.sharedWash; continue }
          const base = glass(P[i], c), lift = sel >= 0 || (q.war && q.rebel)
          P[i] = coast ? c.coast : sel >= 0 && meets ? c.line : twin ? (q.war ? MAP_INK.front : C.void) : meets && c.rim >= 0 ? c.rim : lift && base === c.wash ? c.tint : base }
      }
      traffic(fb, b, o, sel)
    },
    over: (s, b) => {
      const fb = s.fb; if (plain) { topMarks(fb, b, o, held, sel); return }
      stepBack(fb, held.filter((q) => on(q.civ)), dimOf(b, o.zoom))
      for (const q of held) if (q.core < 1.8 && q.plate === 0 && shown(q, o.zoom)) { const i = inks(q.hue, q.tone), X = Math.round(q.x), Y = Math.round(q.y); if (on(q.civ)) lamp(fb, X, Y, i, o.zoom); else fb.set(X, Y, i.tint) }
      topMarks(fb, b, o, held, sel)
    },
  }
}
