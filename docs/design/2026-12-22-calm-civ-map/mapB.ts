/* B. HALOS: every held star wears a round halo of its people's colour and the ground between stays night; one people's halos join, and a dark seam is left only where two peoples meet. */
import { glass, inks, MAP_INK } from './ink'
import { dimOf, halos, heldOf, lamp, shown, sm, stepBack, topMarks, traffic, type Opt } from './dirs'
import type { Hooks, V } from './civ'
export function mapB(o: V, opt: Opt = {}): Hooks {
  let held: ReturnType<typeof heldOf> = []; const sel = opt.sel ?? -1, on = (c: number): boolean => sel < 0 || c === sel
  return {
    under: (s, b) => {
      const fb = s.fb; held = heldOf(b, o, opt.shareOf)
      const grow = Math.min(9, Math.max(2.2, 1.6 + 3.2 * o.zoom)) * (1 - 0.5 * b.system) * sm(0.05, 0.16, o.zoom)
      if (grow > 1) halos(fb, held.filter((q) => shown(q, o.zoom)), (q) => grow + (q.cap ? 1.5 : 0), (q, d, R, x, y) => { const i = inks(q.hue, q.tone); if (!on(q.civ)) return d > R - 1 ? -1 : MAP_INK.sharedWash; const ring = d > R - 1; return ring ? (q.war && q.rebel ? MAP_INK.front : i.ring) : d > (R + q.core) / 2 ? glass(fb.get(x, y), { ...i, ground: i.wash }) : i.disc }, true)
      traffic(fb, b, o, sel)
    },
    over: (s, b) => {
      const fb = s.fb; stepBack(fb, held.filter((q) => on(q.civ)), dimOf(b, o.zoom))
      for (const q of held) if (q.core < 1.8 && q.plate === 0 && shown(q, o.zoom)) { const i = inks(q.hue, q.tone), X = Math.round(q.x), Y = Math.round(q.y); if (on(q.civ)) lamp(fb, X, Y, i, o.zoom); else fb.set(X, Y, i.tint) }
      topMarks(fb, b, o, held, sel)
    },
  }
}
