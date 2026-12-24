import { hash32 } from '../../sim/rng'
import { PALETTE_RGB } from '../palette'
import { laid, stepOf, type Picture } from '../ships/polyPicture'
import { TURNS } from '../ships/ships.constants'
import { COLD, COLD_FROM, GONE_ONE_IN, RUST_FROM_PX, RUST_ONE_IN, RUSTS } from './sights.constants'

const TAU = 2 * Math.PI

/* What is left of a hull's picture after millions of years: every lamp out, its colours gone, rust and holes that turn with it. */
export function coldPicture(whole: Picture, seed: number, len: number, heading: number): Picture {
  const turn = (stepOf(heading, TURNS) * TAU) / TURNS
  const hx = Math.cos(turn)
  const hy = Math.sin(turn)
  const old = len >= RUST_FROM_PX
  const out: { x: number; y: number; ink: number }[] = []
  for (let k = 0; k < whole.ink.length; k++) {
    const x = whole.x[k]
    const y = whole.y[k]
    const spot = hash32(seed, 4096 + Math.round((x * hx + y * hy) / 2) * 64 + Math.round((y * hx - x * hy) / 2))
    if (old && hash32(spot, 1) % GONE_ONE_IN === 0) {
      continue
    }
    const ink = whole.ink[k]
    const light = (PALETTE_RGB[ink * 3] * 0.3 + PALETTE_RGB[ink * 3 + 1] * 0.59 + PALETTE_RGB[ink * 3 + 2] * 0.11) / 255
    const tone = COLD_FROM.filter((from) => light <= from).length
    out.push({ x, y, ink: old && spot % RUST_ONE_IN === 0 ? RUSTS[tone > 1 ? 1 : 0] : COLD[tone] })
  }
  return laid(out)
}
