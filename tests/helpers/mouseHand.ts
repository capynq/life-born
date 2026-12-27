import type { Input } from '../../src/story/flight/input'
import type { Here } from '../../src/story/land/here'
import { landed } from './hintsRig'
import { leads } from './pointRig'

const DT = 1 / 30

/* A landing where the hands are led by the mouse alone, "Mouse control" off; places are those of the ground's picture. */
export function byMouse() {
  const r = landed()
  const { scene, input, go, hands, pilot, draw } = r
  const { ship } = scene
  draw()
  leads(input)
  const to = (x: number, y: number): void => lies(input, scene.here, x, y)
  const down = (): void => void Object.assign(input, { grips: true, gripped: true, lost: false })
  const up = (): void => void Object.assign(input, { grips: false })
  /* The pointer goes there with the button as it is. */
  const drag = (x: number, y: number, seconds = 0.4): void => {
    const { view } = scene.here
    const from = { x: input.mx - view.sx + view.cx, y: input.my - view.sy + view.cy }
    for (let k = 1, n = Math.round(seconds / DT); k <= n; k++) {
      to(from.x + (x - from.x) * k / n, from.y + (y - from.y) * k / n)
      go(DT)
    }
  }
  const { needs } = r.bench
  const breaks = (...parts: ('engine' | 'fins' | 'window' | 'legs')[]): void => {
    for (const k of ['engine', 'fins', 'window', 'legs'] as const) {
      needs.parts[k] = parts.includes(k) ? 0.2 : 1
    }
  }
  const at = (): string => `${pilot.col.toFixed(1)} ${pilot.row.toFixed(1)}`
  return { ...r, ship, to, down, up, drag, breaks, at, needs, by: () => hands.spots.by }
}

function lies(input: Input, here: Here, x: number, y: number): void {
  const { cx, cy, sx, sy } = here.view
  Object.assign(input, { mx: x - cx + sx, my: y - cy + sy })
}
