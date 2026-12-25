import { mix, smooth, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { inkOf, paintBody, sizeOf, type Shining } from '../../map/suns'
import { AHEAD, BEHIND, NEW_SUN, OLD_SUN } from '../jump.constants'

const between = (a: RGB, b: RGB, f: number): RGB => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]

/* The sun she leaves: it shrinks behind her and reddens, and at last it is a star like any other. */
export function paintOldSun(s: Screen, x: number, y: number, sun: Shining, gone: number, pace: number): void {
  const c = between(inkOf(sun), BEHIND, smooth(0, 0.5, gone) * (0.35 + 0.65 * pace))
  const a = 1 - OLD_SUN.fades * smooth(0.3, 1, gone)
  s.glow(x, y, mix(OLD_SUN.light, 12, smooth(0, 0.8, gone)), c, 0.5 * a, 9)
  paintBody(s, x, y, sizeOf(sun) * mix(OLD_SUN.from, OLD_SUN.to, smooth(0, 0.7, gone)), c, a)
}

/* The sun she comes to: a blue-white point that grows, and takes on its true colour as she slows down. */
export function paintNewSun(s: Screen, x: number, y: number, sun: Shining, { gone, pace, share }: { gone: number; pace: number; share: number }): void {
  const c = between(inkOf(sun), AHEAD, (1 - smooth(NEW_SUN.whitens, 1, gone)) * smooth(0, 0.3, pace + 1 - gone))
  const grown = gone ** 2 * (1 - smooth(NEW_SUN.rests, 1, share))
  s.glow(x, y, NEW_SUN.light + NEW_SUN.grows * grown, c, 0.3 + 0.12 * grown, 10)
  s.glow(x, y, 8 + 16 * grown, c, 0.5, 8)
  paintBody(s, x, y, mix(sizeOf(sun), NEW_SUN.from + sizeOf(sun) * NEW_SUN.by * grown, smooth(0, 0.2, share) * (1 - smooth(NEW_SUN.rests, 1, share))), c, 1)
}
