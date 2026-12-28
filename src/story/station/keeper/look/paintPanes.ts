import type { Screen } from '../../../base/screen'
import { INKS } from '../keeper.constants'
import type { Panes } from '../panes'

/* Its light behind a porthole, seen from outside: a pale round that crosses the glass, and what it throws out through it. X, Y is where the station's middle stands, `g` how large it is there. */
export function paintPanes(s: Screen, X: number, Y: number, g: number, panes: Panes, a = 1): void {
  const { now, warm } = panes
  const c = warm ? INKS.warm : INKS.calm
  if (now === null || g < 0.1) {
    return
  }
  const r = now.r * g
  const [x, y] = [Math.round(X + now.x * g), Math.round(Y + now.y * g)]
  const much = now.a * a
  const at = (now.across - 0.5) * 1.5 * r
  const reach = Math.ceil(r)
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      if (i * i + j * j <= r * r + 0.4) {
        const d = Math.hypot(i - at, j - r * 0.1) / Math.max(1, r)
        s.ink(x + i, y + j, c, much * (d < 0.34 ? 1 : Math.max(0.16, 0.75 - d * 0.55)))
      }
    }
  }
  s.glow(x + at, y, Math.max(4, r * 3.4), c, 0.5 * much, 6)
}
