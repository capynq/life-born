import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { turnOf } from '../turnOf'
import type { MarkBrush, MarkCells } from './markLayer'
import type { MarkPlace } from './markPlace'
import { noiseAt } from './noiseSheet'
import { GAS_DISC, GAS_DISC_INKS } from './rare.constants'

const TAU = 2 * Math.PI
const STEPS = 256
const LAST = GAS_DISC_INKS.length - 1

/* By the share of the way from its inner edge to its outer one: how bright the gas is, and the angle its arm stands at. */
const thinned = new Float32Array(STEPS + 1)
const wound = new Float32Array(STEPS + 1)
for (let i = 0; i <= STEPS; i++) {
  const out = i / STEPS
  const from = GAS_DISC.inner + (GAS_DISC.outer - GAS_DISC.inner) * out
  thinned[i] = GAS_DISC.core * (1 - out) ** GAS_DISC.thin + GAS_DISC.rest * (1 - out)
  wound[i] = Math.log(from) * GAS_DISC.wind
}

/* How a star flattened by its spin leans on the screen, with its disc (radians). */
export function spinLeanOf(id: number): number {
  const [least, most] = GAS_DISC.lean
  const h = hash32(id, GAS_DISC.salt)
  return (least + ((h >>> 1) / 2147483648) * (most - least)) * ((h & 1) === 0 ? 1 : -1)
}

function paintHalf(cells: MarkCells, from: number, to: number, at: MarkPlace, near: boolean, time: number): void {
  const { x: cx, y: cy, id } = at
  const r = at.r * at.open
  const { left, top, width, data } = cells
  const lean = spinLeanOf(id)
  const cos = Math.cos(lean)
  const sin = Math.sin(lean)
  const { inner, outer, open } = GAS_DISC
  const turned = ((time / GAS_DISC.turn) % 1) * TAU
  const gain = GAS_DISC.gain * at.dim
  const [least, most] = [(inner * r) ** 2, (outer * r) ** 2]
  for (let y = top + from; y < top + to; y++) {
    const dy = y + 0.5 - cy
    for (let x = left; x < left + width; x++) {
      const dx = x + 0.5 - cx
      const v = (dy * cos - dx * sin) / open
      if (v >= 0 !== near) {
        continue
      }
      const u = dx * cos + dy * sin
      const square = u * u + v * v
      if (square < least || square > most) {
        continue
      }
      const rho = Math.sqrt(square) / r
      const i = (((rho - inner) / (outer - inner)) * STEPS) | 0
      const angle = turnOf(u, v) * TAU - turned
      const arm = GAS_DISC.arm + (1 - GAS_DISC.arm) * (0.5 + 0.5 * Math.cos(angle - wound[i]))
      const grain = noiseAt(Math.cos(angle) * rho * GAS_DISC.grainPoints + id, Math.sin(angle) * rho * GAS_DISC.grainPoints)
      const light = thinned[i] * arm * (GAS_DISC.grain + 2 * (1 - GAS_DISC.grain) * grain) * gain
      const k = Math.min(LAST, Math.floor(light + 1 - bayer(x, y)) - 1)
      if (k >= 0) {
        data[(y - top) * width + x - left] = k + 1
      }
    }
  }
}

/* One half of the gas a flattened star throws off its middle, so the star stands between the two: the far half behind it, the near one in front. */
export const GAS_DISC_BRUSH: Readonly<Record<'far' | 'near', MarkBrush<boolean>>> = {
  far: { slot: 0, inks: GAS_DISC_INKS, light: () => GAS_DISC.light, through: () => 1, wide: GAS_DISC.outer, tall: GAS_DISC.outer * (Math.sin(GAS_DISC.lean[1]) + GAS_DISC.open), least: GAS_DISC.far, pace: (2 * Math.PI * GAS_DISC.outer) / GAS_DISC.turn, paint: paintHalf },
  near: { slot: 1, inks: GAS_DISC_INKS, light: () => GAS_DISC.light, through: () => 1, wide: GAS_DISC.outer, tall: GAS_DISC.outer * (Math.sin(GAS_DISC.lean[1]) + GAS_DISC.open), least: GAS_DISC.far, pace: (2 * Math.PI * GAS_DISC.outer) / GAS_DISC.turn, paint: paintHalf },
}
