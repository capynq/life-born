import { bayer, blended, mix, packed, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here } from '../../land/here'
import { LIGHT } from '../../glove/glove.constants'
import { FIRE_INK, OMEN, SPOT } from '../danger.constants'
import type { Rock } from '../rock'

const DARK = packed(24, 14, 30)
const RIPE = 0.3

/* On the ground under all that stands there: where it will come down. Wide and faint first, then small, sharp and dark, with a rim that glows; white-blue as the glove's light when a push flings it off. */
export function paintSpot(p: Screen, here: Here, rock: Rock): void {
  const { x: sx, y: sy } = rock.spot
  const x = Math.round(here.x(sx))
  const y = Math.round(here.flat(sy))
  const f = rock.flung ? smooth(2.2, 0.2, rock.left) : rock.near ** 1.5
  const come = Math.min(1, rock.age / 1.2)
  const r = mix(SPOT.wide, SPOT.least, f)
  const soft = mix(0.75, 0.06, f)
  const ripe = rock.ripe(RIPE)
  const rim = ripe ? LIGHT : f > 0.55 ? FIRE_INK[1] : OMEN
  const wide = r * 1.3 + 5
  const { w, h, px32 } = p
  for (let j = Math.max(0, Math.ceil(y - wide * FORE)); j <= Math.min(h - 1, y + wide * FORE); j++) {
    for (let i = Math.max(0, Math.ceil(x - wide)); i <= Math.min(w - 1, x + wide); i++) {
      const d = Math.hypot(i - x, (j - y) / FORE)
      const dark = smooth(r * (1 + soft * 0.3), r * (1 - soft), d) * (0.35 + 0.65 * f) * SPOT.dark * come
      if (dark > 0) {
        const o = j * w + i
        px32[o] = blended(px32[o], DARK, Math.round(256 * Math.min(1, Math.floor(dark * 6 + bayer(i, j)) / 6)))
      }
      const off = Math.abs(d - r)
      const lit = (off < 1.1 + f ? 1 : off < 5 ? (1 - off / 5) * 0.5 : 0) * (0.3 + 0.7 * f) * come
      if (lit > 0.02 && (off < 1.1 + f || lit > bayer(i, j) * 0.6)) {
        p.add(i, j, rim[0], rim[1], rim[2], ripe ? Math.min(1, lit * 1.3) : lit)
      }
    }
  }
}
