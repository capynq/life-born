import { mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { SILL } from '../../dash/dash.constants'
import { BEACON } from './road.constants'

const LIT: RGB = [255, 214, 130]

export interface Tips {
  /* So far before a world he sees; null for one out of the picture. */
  readonly off: number | null
  readonly a: number
  /* They stand beside her, larger: her nose is off it, or has just come right. */
  readonly hers: boolean
  /* 0 to 1: her nose has just come right, and all of them stand full, twice as thick and in a light. */
  readonly full: number
  /* Null where nothing may move. */
  readonly t: number | null
}

/* Three small tips from her toward a place, one lit after the other: before a world he sees while her nose is right, and beside her, larger, while it is wrong, as it comes right, or the world is out of the picture. */
export function paintTips(s: Screen, { px, py }: { px: number; py: number }, to: { x: number; y: number }, { off, a, hers, full, t }: Tips): void {
  const [dx, dy] = [to.x - px, to.y - py]
  const d = Math.hypot(dx, dy)
  if (d < 1) {
    return
  }
  const [u, v] = [dx / d, dy / d]
  const apart = BEACON.apart + (hers ? 2 : 0)
  for (let k = 0; k < BEACON.tips; k++) {
    const way = off === null || hers ? BEACON.her + k * apart : d - off - (BEACON.tips - 1 - k) * apart
    if (way < BEACON.her || way > d) {
      continue
    }
    const lit = t === null ? 1 : mix(0.35, 1, Math.max(full, smooth(0.5, 1, Math.cos((t / BEACON.beatS - k / BEACON.tips) * Math.PI * 2))))
    const [cx, cy] = [px + u * way, py + v * way]
    if (cy < s.h - SILL.high) {
      const arm = hers ? BEACON.arm + 2 : BEACON.arm
      if (full > 0) {
        s.glow(cx, cy, arm * 2.4, LIT, a * full * BEACON.glow, 4)
        tip(s, cx - u, cy - v, u, v, a * full, arm)
      }
      tip(s, cx, cy, u, v, a * lit, arm)
    }
  }
}

function tip(s: Screen, x: number, y: number, u: number, v: number, a: number, arm: number): void {
  for (let i = 0; i <= arm; i++) {
    for (const side of i === 0 ? [0] : [-1, 1]) {
      const [cx, cy] = [Math.round(x - u * i - v * i * side), Math.round(y - v * i + u * i * side)]
      s.ink(cx + 1, cy + 1, [6, 8, 16], a * 0.6)
      s.ink(cx, cy, LIT, a)
    }
  }
}
