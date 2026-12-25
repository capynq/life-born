import type { Screen } from '../../base/screen'
import type { RGB } from '../../base/math'
import { layPlate, paintFore } from '../../station/view/fore'
import { spriteOf } from '../../station/view/sprites'
import { CABLE, FIRE, LAMPS, ORE, STAR, UNDER } from '../belt.constants'
import { lampOn } from '../look/lampOn'
import { gleam, paintRelief } from '../look/paintRelief'
import { SEAM, SEEN, WORTH } from './rock.constants'
import type { RockPorts, RockScene } from './rockScene'

/* The star on its round about the rock, behind it. */
function star(s: Screen, X: number, Y: number, bearing: number, ink: RGB): void {
  const far = UNDER + s.h / 2 - STAR.under
  const x = X + Math.cos(bearing) * far
  const y = Y + Math.sin(bearing) * far
  s.glow(x, y, STAR.glow, ink, 0.55, 9)
  s.glow(x, y, STAR.r * 4, ink, 0.9, 6)
  s.disc(x, y, STAR.r, STAR.ink)
}

/* The rock with all that is on it; X, Y is where its middle stands. */
export function paintRock(s: Screen, X: number, Y: number, at: RockScene, { star: ink, relief, small, inks, hue, ship, calm }: RockPorts): void {
  const { rock, walker, torch, seam, perils, ground, day, out } = at
  const { hatch } = ground.plan
  const m = relief(rock)
  star(s, Math.round(s.w / 2), Y, at.star, ink)
  const { other } = perils
  perils.passer.paint(s, X, Y, at.star, small(other), inks(other))
  paintRelief(s, m, { x: X, y: Y, turn: 0, size: 1, star: at.star }, inks(rock))
  const own = hue(rock)
  if (m.scale === 1) {
    lampOn(s, m, X, Y, own, { ...LAMPS.ship, x: hatch.x + LAMPS.ship.x, y: hatch.y + LAMPS.ship.y })
    if (out) {
      const { x, y } = walker.middle
      lampOn(s, m, X, Y, own, { ...LAMPS.helm, x: x + (walker.left ? -1 : 1) * LAMPS.helm.x, y: y + LAMPS.helm.y })
    }
    const { flame } = torch
    if (flame !== null) {
      const flares = calm ? 1 : 0.88 + 0.12 * Math.sin(at.t * 5.1) * Math.sin(at.t * 3.3)
      lampOn(s, m, X, Y, own, { ...flame, y: flame.y - 5, z: 9, r: SEAM.light, c: FIRE.light, a: 1.5 * flares })
    }
  }
  for (const l of rock.lodes) {
    const shines = l.there && !l.buried ? gleam(at.star, -Math.PI / 2 + l.x / 400) : 0
    s.glow(X + l.x, Y + l.y - 2, 26, ORE.glow, 0.8 * shines, 6)
  }
  perils.shelf?.paint(s, X, Y, at.star, inks(rock))
  perils.tethers.paint(s, X, Y, calm)
  ship(s, X + hatch.x, Y + hatch.y, at.star, 0.85 * (1 - day), perils.tethers.lean)
  seam.paint(s, X, Y, walker.middle)
  torch.paint(s, X, Y)
  at.pieces.paint(s, X, Y, day)
  perils.paint(s, X, Y, day)
  if (out) {
    const { x, y } = walker.middle
    if (!at.fetcher.has) {
      at.cord.paint(s, { x: X + at.cord.tied.x, y: Y + at.cord.tied.y }, { x: X + x, y: Y + y }, (x1) => Y + at.under(x1 - X))
    }
    paintFore(s, X, Y, { walker, carry: at.carry, fetcher: at.fetcher, hands: at.hands, t: at.t, calm })
  }
}

/* What she has of ore hangs at her side: whole lumps, and the small ones that are over. */
export function paintWon(s: Screen, x: number, y: number, ore: number): void {
  const lumps = Math.floor(ore / WORTH)
  for (let k = 0; k < Math.min(SEEN, lumps + (ore % WORTH)); k++) {
    const [ox, oy] = [x - 24 - (k % 2) * 9, y + 6 + k * 9]
    s.stroke(x - 10, y + 8, ox, oy, CABLE.dark, 0.8)
    layPlate(s, spriteOf(k < lumps ? `lump${(k % 4) as 0 | 1 | 2 | 3}` : 'ore', k * 1.3), Math.round(ox), Math.round(oy))
  }
}
