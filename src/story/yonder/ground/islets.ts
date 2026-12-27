import type { Field } from '../../../render/closer/land/field'
import type { TableNoise } from '../../../render/closer/land/noise'
import { wallFacing } from '../../../render/closer/light/normals'
import { M, WATERS } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { hash } from '../../base/math'
import { CORE } from '../../land/edge/edge.constants'
import type { Barred } from '../../land/edge/lots'
import { FORE, MIDDLE } from '../../land/ground/ground.constants'
import type { Islet } from '../yonder'
import { BEACH, ISLETS } from '../yonder.constants'

const SALT = 0x69736c65

/* How high it rises out of the sea there: a beach, then a low back of rock. Below 0 it is sea. */
function riseAt(noise: TableNoise, { col, row }: Islet, x: number, y: number): number {
  const dx = x - col
  const dy = (y - row) / FORE
  const a = Math.atan2(dy, dx)
  const r = ISLETS.r * (BEACH.least + BEACH.varies * noise.at(Math.cos(a) * BEACH.turns + col, Math.sin(a) * BEACH.turns + row))
  return 1 - Math.hypot(dx, dy) / r
}

function raise(f: Field, noise: TableNoise, isle: Islet): void {
  const reach = ISLETS.r * 2
  for (let row = isle.row - reach; row <= isle.row + reach; row++) {
    for (let col = isle.col - reach; col <= isle.col + reach; col++) {
      const up = riseAt(noise, isle, col, row)
      const o = row * f.w + col
      if (up <= 0 || !WATERS.has(f.matTop[o])) {
        continue
      }
      const high = Math.max(1, Math.round((Math.min(1, up * BEACH.steep) + (noise.at(col / 6, row / 6) - 0.5) * BEACH.rough) * ISLETS.high))
      f.top[o] = f.ground[o] = f.base[o] = f.eave[o] = high
      f.matTop[o] = up < BEACH.wet ? M.sandDark : up < BEACH.sand ? M.sand : noise.at(col / 4, row / 4) < 0.5 ? M.rockA : M.rockB
      f.matWall[o] = M.rockB
      f.wallTo[o] = wallFacing(col - isle.col, row - isle.row)
    }
  }
}

/* Small islands off the shores, a leap from where one can still stand, the nearest to the landing first. `far` is how far each cell lies from the shore. */
export function layIslets(f: Field, noise: TableNoise, far: Float32Array, seed: number, barred: Barred): Islet[] {
  const key = hash32(seed, SALT) & 0xffff
  const { from, to, r, apart, most, draws, gem } = ISLETS
  const { left, right, top, bottom } = CORE
  const away = ({ col, row }: Islet): number => Math.hypot(col - MIDDLE.col, (row - MIDDLE.row) / FORE)
  const spots = Array.from({ length: draws }, (_, k): Islet => ({ col: Math.round(left + hash(key + k, 401) * (right - left)), row: Math.round(top + hash(key + k, 402) * (bottom - top)), gem: false }))
    .filter(({ col, row }) => WATERS.has(f.matTop[row * f.w + col]) && far[row * f.w + col] > from + r && far[row * f.w + col] < to + r && !barred({ col, row }, r))
    .sort((a, b) => away(a) - away(b))
  const out: Islet[] = []
  for (const k of spots) {
    if (out.length < most && out.every((q) => Math.hypot(q.col - k.col, (q.row - k.row) / FORE) > apart)) {
      out.push({ ...k, gem: hash(key + k.col, 403) < gem })
    }
  }
  out.forEach((k) => raise(f, noise, k))
  return out
}
