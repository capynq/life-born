/* C. CITY LIGHTS: no ground and no border. The galaxy sinks into the night, an inhabited star burns in its people's colour, and its glow runs into its neighbours', so a people that lives close together glows as one. Routes are lights in flight. */
import { inks } from './ink'
import { collar, dimOf, heldOf, shown, sm, stepBack, topMarks, traffic, type Opt } from './dirs'
import type { Hooks, V } from './civ'
export function mapC(o: V, opt: Opt = {}): Hooks {
  const sel = opt.sel ?? -1, on = (c: number): boolean => sel < 0 || c === sel
  return {
    over: (s, b) => {
      const fb = s.fb, held = heldOf(b, o, opt.shareOf), near = sm(2, 4, o.zoom), far = sm(0.05, 0.12, o.zoom), N = 24, W = Math.ceil(o.w / N) + 6, cell = new Map<number, number>(), key = (q: { x: number; y: number }): number => (Math.floor(q.y / N) + 3) * W + Math.floor(q.x / N) + 3
      for (const q of held) cell.set(key(q), (cell.get(key(q)) ?? 0) + 1)
      stepBack(fb, near > 0 ? held.filter((q) => on(q.civ)) : [], dimOf(b, o.zoom, 0.38), 0, 0.3 + 0.2 * near)
      for (const q of held) {
        if (!shown(q, o.zoom)) continue
        const i = inks(q.hue, q.tone), X = Math.round(q.x), Y = Math.round(q.y), lit = on(q.civ)
        if (q.plate === 0) {
          if (!lit) { fb.set(X, Y, i.shade); continue }
          if (near < 0.5) { const R = Math.max(o.zoom < 0.24 + 0.12 * ((q.id * 0.7548) % 1) ? 0 : 1, Math.min(4, q.core * 0.9)), n = Math.ceil(R); for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) { const d = Math.hypot(x, y); if (d <= R + 0.2) fb.set(X + x, Y + y, d < Math.max(0.5, R * 0.5) ? i.pale : i.body) } }
          else collar(fb, q, q.core + 1, i.body)
        }
        if (lit) fb.emit(X, Y, i.route, ((q.cap ? 2 : 1) * 150 * far) / (3 + (cell.get(key(q)) ?? 1)))
      }
      traffic(fb, b, o, sel, 1.5)
      topMarks(fb, b, o, held, sel)
    },
  }
}
