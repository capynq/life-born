import type { RGB } from '../../base/math'
import type { Input } from '../../flight/input'
import { MANNERS, ON_WORLD, type Key } from '../../hints/hints.constants'
import type { Picture } from './answer.constants'

/* A world as its own colour shows it, small. */
export interface Seen {
  c: RGB
  bands: boolean
}

/* What her gauges need to show the way to what helps: the key that looks, none where her light would find nothing by it, and the nearest world here that was read to have it. */
export interface Guide {
  key(): Key | null
  where(by: Picture): Seen | null
}

/* `aloft`: it is worlds she looks at. */
export const lookKey = ({ byMouse }: Pick<Input, 'byMouse'>, aloft: boolean): Key => (!byMouse ? MANNERS.scan.keys : aloft ? ON_WORLD : MANNERS.scan.mouse).key
