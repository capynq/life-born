import { BAYER, blended, mix, packed, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE } from '../../land/ground/ground.constants'
import type { Here } from '../../land/here'
import { kept } from '../../land/near/nearScreen'
import { LIGHT } from '../../glove/glove.constants'
import { FIRE_INK, OMEN, SPOT } from '../danger.constants'
import type { Rock } from '../rock'

const DARK = packed(24, 14, 30)
const RIPE = 0.3
/* From its middle outward, so many places a cell: how dark it is there, in steps, and how bright. */
const BY = 8
const dark = new Float32Array(1024)
const lit = new Float32Array(1024)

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
  const wide = Math.ceil(r * 1.3 + 5)
  const edge = 1.1 + f
  const keep = [0, 1, 2].map((k) => (ripe ? 1.3 : 1) * (rim[k] / 255))
  for (let k = 0; k <= wide * BY; k++) {
    const d = k / BY
    dark[k] = 6 * smooth(r * (1 + soft * 0.3), r * (1 - soft), d) * (0.35 + 0.65 * f) * SPOT.dark * come
    const off = Math.abs(d - r)
    lit[k] = (off < edge ? 1 : off < 5 ? (1 - off / 5) * 0.5 : 0) * (0.3 + 0.7 * f) * come
  }
  const { fine, w, px32 } = p
  const least = 0.6 * lit[Math.round(r * BY)]
  for (let j = Math.max(0, Math.ceil((y - wide * FORE) * fine)); j < Math.min(p.h, y + wide * FORE) * fine; j++) {
    const down = (((j + 0.5) / fine - 0.5 - y) / FORE) ** 2
    const row = (j & 3) << 2
    const half = Math.sqrt(Math.max(0, wide * wide - down))
    const end = Math.min(w, x + half) * fine
    for (let i = Math.max(0, Math.ceil((x - half) * fine)); i < end; i++) {
      const u = (i + 0.5) / fine - 0.5 - x
      const k = (Math.sqrt(u * u + down) * BY) | 0
      const grain = BAYER[row | (i & 3)]
      const o = j * w * fine + i
      const q = (dark[k] + grain) | 0
      if (q > 0) {
        px32[o] = blended(px32[o], DARK, Math.round(256 * Math.min(1, q / 6)))
      }
      const a = lit[k]
      if (a > 0.02 && (a > least || a > grain * 0.6)) {
        px32[o] = kept(px32[o], Math.round(256 * (1 - Math.min(1, keep[0] * a))), Math.round(256 * (1 - Math.min(1, keep[1] * a))), Math.round(256 * (1 - Math.min(1, keep[2] * a))))
      }
    }
  }
}
