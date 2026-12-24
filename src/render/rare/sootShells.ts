import { hash32 } from '../../sim/rng'
import { bayer } from '../dither'
import { turnOf } from '../turnOf'
import type { MarkBrush, MarkCells } from './markLayer'
import { smooth, type MarkPlace } from './markPlace'
import { noiseAt } from './noiseSheet'
import { PARTNER_AT, SHELL_BLUR, SHELL_INKS, SHELL_THREAD, SHELL_TORN, SHELLS } from './rare.constants'

const STEPS = 256

/* Where a partner stands from the giant's middle (px). */
export interface Partner {
  dx: number
  dy: number
}

/* How dense a shell is along the way to the next, and the soot by its distance out. */
const crest = new Float32Array(STEPS)
const thinned = new Float32Array(STEPS + 1)
const tornBy = new Float32Array(STEPS + 1)
for (let i = 0; i < STEPS; i++) {
  const way = i / STEPS
  crest[i] = way < SHELLS.crest ? (way / SHELLS.crest) ** SHELLS.rise : Math.exp(-(way - SHELLS.crest) * SHELLS.fall)
}
for (let i = 0; i <= STEPS; i++) {
  const out = (i / STEPS) * SHELLS.to
  thinned[i] = SHELLS.gain * Math.exp(-Math.max(0, out - SHELLS.thinFrom) / SHELLS.thin) * (1 - smooth(SHELLS.endFrom, SHELLS.to, out))
  tornBy[i] = SHELL_TORN.least + SHELL_TORN.more * smooth(SHELL_TORN.from, SHELL_TORN.to, i / STEPS)
}

function paintShells(cells: MarkCells, from: number, to: number, at: MarkPlace, partner: Partner | null, time: number): void {
  const { x: cx, y: cy, id } = at
  /* From afar the shells lie closer together, where they blur, and thin out over the way there is from the star to the last. */
  const r = at.r * at.open
  const star = SHELLS.from / at.open
  const spread = (SHELLS.to - 1) / (SHELLS.to - 1 / at.open)
  const sharp = smooth(SHELL_BLUR.fromPx, SHELL_BLUR.toPx, SHELLS.gap * r)
  const { left, top, width, data } = cells
  const flown = time / SHELLS.pace
  const seed = hash32(id, SHELLS.salt) & 1023
  const drift = flown * SHELLS.gap
  const anchor = partner === null ? { turn: 0, out: drift, wind: 0 } : { turn: turnOf(partner.dx / SHELLS.wide, partner.dy), out: Math.min(PARTNER_AT, Math.hypot(partner.dx / SHELLS.wide, partner.dy) / r), wind: 1 }
  const gain = at.dim * SHELL_INKS.length
  const floor = SHELLS.floor * SHELL_INKS.length
  const [least, most] = [(star * r) ** 2, (SHELLS.to * r) ** 2]
  for (let y = top + from; y < top + to; y++) {
    const dy = y + 0.5 - cy
    for (let x = left; x < left + width; x++) {
      const dx = (x + 0.5 - cx) / SHELLS.wide
      const square = dx * dx + dy * dy
      if (square < least || square > most) {
        continue
      }
      const out = Math.sqrt(square) / r
      const turn = turnOf(dx, dy)
      const warp = SHELLS.warp * (noiseAt(turn * STEPS + seed, out * 12) - 0.5)
      const way = (out - anchor.out) / SHELLS.gap + anchor.wind * (turn - anchor.turn) + SHELLS.crest + warp
      const far = SHELLS.to - (SHELLS.to - out) * spread
      const dense = (SHELL_BLUR.mean + sharp * (crest[((way - Math.floor(way)) * STEPS) & (STEPS - 1)] - SHELL_BLUR.mean)) * thinned[Math.max(0, (far / SHELLS.to) * STEPS) | 0]
      if (dense * gain * (SHELL_THREAD.least + SHELL_THREAD.more) < floor) {
        continue
      }
      const gas = out - drift
      const torn = tornBy[(noiseAt(turn * SHELL_TORN.round + seed, gas * SHELL_TORN.out) * STEPS) | 0]
      const thread = SHELL_THREAD.least + SHELL_THREAD.more * noiseAt(turn * SHELL_THREAD.round, gas * SHELL_THREAD.out + seed)
      const v = dense * torn * thread * gain - floor
      const k = Math.min(SHELL_INKS.length, Math.floor(v + 1 - bayer(x, y)))
      if (k > 0) {
        data[(y - top) * width + x - left] = k
      }
    }
  }
}

/* The soot a carbon giant puffs out, drawn before the star: shells one behind the other on their way out, or, with a partner, one long spiral that it winds as it goes round. */
export const SOOT_BRUSH: MarkBrush<Partner | null> = { slot: 2, inks: SHELL_INKS, light: () => 0, through: () => 1, wide: SHELLS.to * SHELLS.wide, tall: SHELLS.to, least: SHELLS.least, pace: SHELLS.gap / SHELLS.pace, paint: paintShells }
