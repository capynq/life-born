import type { RGB } from '../../base/math'
import type { Picture } from './answer.constants'

/* A world as its own colour shows it, small. */
export interface Seen {
  c: RGB
  bands: boolean
}

/* What her gauges need to show the way to what helps: the nearest world here that was read to have it. */
export interface Guide {
  where(by: Picture): Seen | null
}
