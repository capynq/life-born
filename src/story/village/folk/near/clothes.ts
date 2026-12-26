import type { RGB } from '../../../base/math'
import { stuffOf, type Stuff } from '../../../land/near/figure/stuff'
import type { Looks } from '../looks'

export interface Clothes {
  coat: Stuff
  belt: Stuff
  skin: Stuff
  hair: Stuff
  legs: Stuff
  feet: Stuff
  cap: Stuff
}

/* As everybody, and with a craft in the colour of their people. */
const known = { plain: new WeakMap<Looks, Clothes>(), craft: new WeakMap<Looks, Clothes>() }

/* An ink with its shade as a stuff in five tones; shades lean to the blue of the sky. */
export function dyed(light: RGB, dark: RGB): Stuff {
  const between = (k: number): RGB => [light[0] + (dark[0] - light[0]) * k, light[1] + (dark[1] - light[1]) * k, light[2] + (dark[2] - light[2]) * k]
  return stuffOf([[dark[0] * 0.74, dark[1] * 0.74, dark[2] * 0.84], dark, between(0.45), light, [Math.min(255, light[0] * 1.13 + 8), Math.min(255, light[1] * 1.12 + 7), Math.min(255, light[2] * 1.08 + 5)]])
}

/* What one wears, made once. */
export function clothesOf(looks: Looks, craft: boolean): Clothes {
  const all = craft ? known.craft : known.plain
  const had = all.get(looks)
  if (had !== undefined) {
    return had
  }
  const { b, s, S, h, H, l, L, f, y, Y } = looks.inks
  const { c, d } = craft ? looks.dye : { c: looks.inks.c, d: looks.inks.d }
  const half = (k: RGB): RGB => [k[0] * 0.7, k[1] * 0.7, k[2] * 0.75]
  const made = { coat: dyed(c, d), belt: dyed(b, half(b)), skin: dyed(s, S), hair: dyed(h, H), legs: dyed(l, L), feet: dyed(f, half(f)), cap: dyed(y, Y) }
  all.set(looks, made)
  return made
}
