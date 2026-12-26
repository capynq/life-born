import { inkOf, type Ink } from '../../render/closer/light/ink'
import type { RGB } from '../base/math'
import { DYE } from './village.constants'
import type { People } from './village'

/* A colour by its place on the wheel in turns, how strong and how light it is. */
function hueRgb(h: number, s: number, l: number): RGB {
  const at = (k: number): number => {
    const q = (((h + k) % 1) + 1) % 1
    return Math.round(255 * (l + s * Math.min(l, 1 - l) * Math.max(-1, Math.min(1, Math.abs(q * 6 - 3) - 1.5))))
  }
  return [at(0), at(2 / 3), at(1 / 3)]
}

/* What a people dyes its cloth with: every people its own colour, as far from others as its own hue is turned. */
export const dyeOf = ({ hue }: Pick<People, 'hue'>): RGB => hueRgb(DYE.from + (hue / 40) * DYE.wide, DYE.strong, DYE.light)

export const inkOfPeople = (people: People | null): Ink => (people === null ? {} : inkOf(`#${dyeOf(people).map((v) => v.toString(16).padStart(2, '0')).join('')}`))
