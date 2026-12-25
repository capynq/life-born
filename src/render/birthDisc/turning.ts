import { bayer } from '../dither'
import { lightOf } from '../glass/glassInks'
import { PALETTE_RGB } from '../palette'
import { WARM_DITHER } from './disc.constants'

const lights = Array.from({ length: PALETTE_RGB.length / 3 }, (_, ink) => lightOf(ink))
const lightest = Math.max(...lights)
const inkTurnsAt = Float32Array.from(lights, (light) => (1 - WARM_DITHER) * Math.sqrt(light / lightest))

/* As a star's light leaves a giant and its disc, the share of that change at which a pixel told in `ink` by the star goes over to their own glow: the darkest first, where nothing outshines it, the brightest rings last. */
export function turnedAt(ink: number, x: number, y: number): number {
  return inkTurnsAt[ink] + WARM_DITHER * bayer(x, y)
}
