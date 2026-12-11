import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { put } from './planetPrimitives'

/* How awake a comet is at `rAU` from its star: 0 beyond ACTIVE_FAR_AU (a bare frozen nucleus, no coma, no tail), 1 inside ACTIVE_FULL_AU, rising as 1 / r between. Every part of the picture that grows near the star (coma, tails, jets) reads this one number, so the system head and the close-up body agree. */
const ACTIVE_FAR_AU = 5
const ACTIVE_FULL_AU = 0.7
const GIANT_TIER = 4

export function cometActivity(rAU: number): number {
  if (!(rAU > 0)) {
    return 1
  }
  const t = (ACTIVE_FAR_AU / rAU - 1) / (ACTIVE_FAR_AU / ACTIVE_FULL_AU - 1)
  return t <= 0 ? 0 : t >= 1 ? 1 : t
}

/* The head's tail on the system view in px: a FROZEN_TAIL_PX streak on a frozen comet (so a comet far out still reads as one and not as a planet's dot), up to HEAD_TAIL_PX (a giant's longer) when fully awake. The close-up body's tail never starts shorter, so the hand-over does not pop. */
const HEAD_TAIL_PX = 9
const GIANT_TAIL_PX = 13
const FROZEN_TAIL_PX = 3
const HEAD_TAIL_FAR_AU = 20

/* The head's tail starts to grow further out than the close-up's coma (HEAD_TAIL_FAR_AU), so on the system view the streak lengthens over the whole watched fall. */
export function headTailPx(rAU: number, tier: number): number {
  const t = rAU > 0 ? (HEAD_TAIL_FAR_AU / rAU - 1) / (HEAD_TAIL_FAR_AU / ACTIVE_FULL_AU - 1) : 1
  const grow = t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(t, 0.5)
  return FROZEN_TAIL_PX + (tier >= GIANT_TIER ? GIANT_TAIL_PX : HEAD_TAIL_PX) * grow
}

const HEAD_GLOW = 0.22
const CORE_FULL = 0.8
const CORE_HALF = 0.4
const TAIL_FADE_POW = 0.9
const TAIL_SIDE_ALPHA = 0.3

/* The comet as the system view shows it (LB-129 P1), and as the close-up shows it while its nucleus is under a pixel: a 1 px bright core with a dim cross (3 px across), white-blue for a big comet and warm and fuller for a giant one, a tail of dimming pixels away from the star that grows as it nears the star, and a touch of glow. `withTail` false draws the head alone (the close-up body draws its own tail). `alpha` dims the whole (the system's fade, a shielded comet): the core and cross step down the palette rather than dithering, so a dim head keeps its shape (the cross goes below CORE_HALF, the core never). */
export function drawCometHead(fb: Framebuffer, x: number, y: number, tier: number, rAU: number, tailX: number, tailY: number, alpha: number, withTail = true): void {
  if (alpha <= 0) {
    return
  }
  const giant = tier >= GIANT_TIER
  const hx = Math.round(x)
  const hy = Math.round(y)
  const tail = withTail ? headTailPx(rAU, tier) : 0
  const near = giant ? C.sand : C.ice
  const mid = giant ? C.rockyDust : C.teal
  const far = giant ? C.darkRock : C.indigo
  for (let j = 1; j <= tail; j++) {
    const fade = Math.pow(1 - j / (tail + 1), TAIL_FADE_POW)
    const px = hx + tailX * j
    const py = hy + tailY * j
    put(fb, px, py, j <= 2 ? near : j <= tail * 0.5 ? mid : far, j <= 2 ? alpha : alpha * fade)
    if (j > 3 && j > tail * 0.4) {
      put(fb, px - tailY, py + tailX, far, alpha * fade * TAIL_SIDE_ALPHA)
      put(fb, px + tailY, py - tailX, far, alpha * fade * TAIL_SIDE_ALPHA)
    }
  }
  if (alpha >= CORE_HALF) {
    const arm = alpha >= CORE_FULL ? (giant ? C.sand : C.teal) : giant ? C.rockyDust : C.indigo
    fb.set(hx + 1, hy, arm)
    fb.set(hx - 1, hy, arm)
    fb.set(hx, hy + 1, arm)
    fb.set(hx, hy - 1, arm)
    if (giant) {
      const corner = alpha >= CORE_FULL ? C.rockyDust : C.darkRock
      fb.set(hx + 1, hy + 1, corner)
      fb.set(hx - 1, hy - 1, corner)
      fb.set(hx + 1, hy - 1, corner)
      fb.set(hx - 1, hy + 1, corner)
    }
  }
  const core = alpha >= CORE_FULL ? (giant ? C.starPale : C.white) : alpha >= CORE_HALF ? (giant ? C.sand : C.ice) : C.steel
  fb.set(hx, hy, core)
  fb.emit(hx, hy, giant ? C.starPale : C.ice, HEAD_GLOW * alpha)
}
