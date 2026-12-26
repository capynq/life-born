import { TAU, type RGB } from '../../../base/math'
import { PICTURES } from '../../../dash/answer/answer.constants'
import { FAR_INK } from '../../../paint/space'
import { gladness, ship, space, world } from '../cast'
import type { Film } from '../films'
import type { Stage } from '../stage'

const GIANT = { x: 27, y: 45, r: 31 } as const
const TANK = { x: 50, y: 9, r: 6, low: 0.12 } as const
const HOLLOW: RGB = [16, 18, 36]
const GLASS: RGB = [250, 214, 170]

/* Her tank as a round glass, `full` of it filled, as her own gauge shows it. */
function tank({ s, t }: Stage, full: number): void {
  const { x, y, r } = TANK
  const { c } = PICTURES.flask
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j)
      if (d <= r + 0.3) {
        const wave = Math.sin(t * 3 + i * 0.8) * 0.6
        s.ink(x + i, y + j, d > r - 0.8 ? GLASS : j + wave > r - full * r * 2 ? c : HOLLOW)
      }
    }
  }
}

/* Low over a great world of gas she drinks from it as she flies, and her tank fills. */
export const SKIM: Record<'skim', Film> = {
  skim: { lasts: 4.2, down: [0.12, 0.84], still: [0.16, 0.8], play: (k) => {
    const f = k.at(0.06, 0.94)
    const full = TANK.low + (0.98 - TANK.low) * k.at(0.2, 0.82)
    const x = 5 + f * 44
    const y = 25 - Math.sin(f * Math.PI) * 6
    space(k, f * 5)
    world(k, GIANT.x, GIANT.y, GIANT.r, FAR_INK['gas-giant'], true)
    for (let n = 0; n < 9 && k.in(0.18, 0.86); n++) {
      const g = (k.t * 1.3 + n / 9) % 1
      const a = (n / 9) * TAU
      k.s.add(x + Math.cos(a) * 9 * (1 - g), y + 4 + (1 - g) * (8 + 3 * Math.sin(a)), ...PICTURES.flask.c, Math.sin(g * Math.PI) * 0.9)
    }
    ship(k, { x, y, heading: (f - 0.5) * 0.5, len: 18, fire: k.down ? 1 : 0 })
    tank(k, full)
    gladness(k, TANK.x, TANK.y, (k.f - 0.82) / 0.17)
  } },
}
