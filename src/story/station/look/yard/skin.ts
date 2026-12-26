import { clamp, hash, type RGB } from '../../../base/math'
import { shadeOf } from '../shapes'
import { NEW } from './inks'

export interface Clean { wide: number; r: number; salt: number; mid: number; band: RGB }

/* The skin of a round body that is looked after: clean plates in hoops, and a belt in the people's colour. */
export function cleanOf({ wide, r, salt, mid, band }: Clean) {
  return (x: number, y: number): RGB => {
    const v = clamp((y - mid + 0.5) / r, -1, 1)
    const hoop = Math.floor((x + 600) / wide)
    const at = (Math.asin(v) + 2) * 2.6 + hash(hoop, salt + 7) * 0.8
    const c = v > 0.5 && v < 0.68 ? band : shadeOf(NEW, Math.floor(at) * 57 + hoop, salt + 1, 3)
    const seam = (x + 600) % wide < 1 || at % 1 < 2.6 / (r * Math.max(0.2, Math.sqrt(1 - v * v)))
    return seam ? [c[0] * 0.55, c[1] * 0.55, c[2] * 0.6] : c
  }
}
