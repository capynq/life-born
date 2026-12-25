import type { RGB } from '../base/math'
import { STARS } from './sky.constants'

/* The colour of a star's light, by its mass in suns. */
export function starInk(suns: number): RGB {
  let ink = STARS[0].ink
  for (const s of STARS) {
    if (suns >= s.from) {
      ink = s.ink
    }
  }
  return ink
}
