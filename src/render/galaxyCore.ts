import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { CORE } from './galaxyForm.constants'
import { smooth } from './galaxyShape'
import { C } from './palette'

const ACROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

/* A feeding hole lights the middle of its galaxy from afar: a white point, four short rays, and while its jets run a thin one each way along the hole's own axis. It leaves as the hole itself comes into view. */
export function drawCore(fb: Framebuffer, cx: number, cy: number, R: number, feed: number, jet: number, axis: number, alpha: number): void {
  const share = alpha * (1 - smooth(CORE.gonePx[0], CORE.gonePx[1], 2 * R))
  if (feed <= CORE.from || share <= 0.05) {
    return
  }
  const x = Math.round(cx) - 1
  const y = Math.round(cy) - 1
  const strong = smooth(CORE.feed[0], CORE.feed[1], feed) * share
  if (jet > 0.05 && R > CORE.jetFrom) {
    drawJets(fb, x, y, R * CORE.jetReach * jet, axis, share)
  }
  const rays = R < 18 ? 1 + Math.round(strong) : Math.round((1 + 3 * strong) * 1.6)
  for (let j = 1; j <= rays; j++) {
    for (const [a, b] of ACROSS) {
      fb.set(x + a * j, y + b * j, j < rays * 0.5 ? C.white : C.starWhiteBlue)
    }
  }
  fb.set(x, y, C.white)
  fb.emit(x, y, C.starWhiteBlue, (CORE.glow[0] + (CORE.glow[1] - CORE.glow[0]) * strong) * share)
}

function drawJets(fb: Framebuffer, x: number, y: number, long: number, axis: number, share: number): void {
  const ca = Math.cos(axis)
  const sa = Math.sin(axis)
  for (const way of [1, -1]) {
    for (let j = 1; j < long; j += 0.5) {
      const t = j / long
      const wide = Math.max(0, t - 0.35) * long * 0.14
      for (let e = -wide; e <= wide; e += 0.5) {
        const px = Math.floor(x + 0.5 + ca * j * way - sa * e)
        const py = Math.floor(y + 0.5 + sa * j * way + ca * e)
        if ((1 - t) * 1.4 * share > bayer(px, py)) {
          fb.set(px, py, t < 0.22 ? C.ice : t < 0.5 ? C.cyan : C.teal)
        }
      }
    }
  }
}
