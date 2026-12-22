import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { FROZEN_TAIL_PX, GIANT_DIM_INKS, GIANT_INKS, GIANT_TAIL_PX, GIANT_TIER, HEAD_DIM_INKS, HEAD_FAINT_INK, HEAD_GLOW, HEAD_GLOW_WAKE, HEAD_INKS, HEAD_WAKE, TAIL_FAR_AU, TAIL_PX } from './comet.constants'

/* How awake a comet is at `rAU` from its star: 0 beyond ACTIVE_FAR_AU (a bare frozen nucleus, no coma, no tail), 1 inside ACTIVE_FULL_AU, rising as 1 / r between. Every part of the picture that grows near the star (coma, tails, jets) reads this one number, so the system head and the close-up body agree. */
const ACTIVE_FAR_AU = 5
const ACTIVE_FULL_AU = 0.7

export function cometActivity(rAU: number): number {
  if (!(rAU > 0)) {
    return 1
  }
  const t = (ACTIVE_FAR_AU / rAU - 1) / (ACTIVE_FAR_AU / ACTIVE_FULL_AU - 1)
  return t <= 0 ? 0 : t >= 1 ? 1 : t
}

/* The length of a comet's tail on the system view in px. It starts to grow further out than the coma (TAIL_FAR_AU), so the streak lengthens over the whole watched fall; the close-up body's tail never starts shorter, so the hand-over does not pop. */
export function headTailPx(rAU: number, tier: number): number {
  const t = rAU > 0 ? (TAIL_FAR_AU / rAU - 1) / (TAIL_FAR_AU / ACTIVE_FULL_AU - 1) : 1
  const grow = t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(t, 0.5)
  return FROZEN_TAIL_PX + (tier >= GIANT_TIER ? GIANT_TAIL_PX : TAIL_PX) * grow
}

/* Which way a comet's dust bends, from its seed. */
export function dustSide(shape: number): number {
  return ((shape >>> 1) & 1) === 0 ? 1 : -1
}

const CORE_FULL = 0.8
const CORE_HALF = 0.4

/* The head of a comet as the system view shows it (LB-129, LB-134), and as the close-up shows it while its nucleus is under a pixel: a small bright ball, white-blue for a big comet and warm and wider for a giant one, a pixel wider near its star, with a touch of glow. `alpha` dims it (the system's fade, a shielded comet): the inks step down rather than dither, so a dim head keeps its shape, down to its core alone. */
export function drawCometHead(fb: Framebuffer, x: number, y: number, tier: number, rAU: number, alpha: number): void {
  if (alpha <= 0) {
    return
  }
  const giant = tier >= GIANT_TIER
  const act = cometActivity(rAU)
  const hx = Math.round(x)
  const hy = Math.round(y)
  const r = alpha < CORE_HALF ? 0 : 1 + (act > HEAD_WAKE ? 1 : 0) + (giant ? 1 : 0)
  const inks = alpha >= CORE_FULL ? (giant ? GIANT_INKS : HEAD_INKS) : giant ? GIANT_DIM_INKS : HEAD_DIM_INKS
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j)
      if (d <= r + 0.2) {
        fb.set(hx + i, hy + j, r === 0 ? HEAD_FAINT_INK : inks[d < 0.5 ? 0 : d <= 1 ? 1 : 2])
      }
    }
  }
  fb.emit(hx, hy, giant ? C.starPale : C.ice, (HEAD_GLOW + HEAD_GLOW_WAKE * act) * alpha)
}
