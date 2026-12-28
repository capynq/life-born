import type { Tells } from '../../hints/cue'
import type { Post } from '../post'
import { FLAME } from '../yard/yard.constants'

/* What the tool's key does out on a hull, for the picture beside it: what he has for the old one of a dead station, his line while that is out, the flame at his plate's rim, else the line; null when it does nothing there. */
export function toolOut({ station: { line, walker, keeper }, yard }: Pick<Post, 'station' | 'yard'>): Tells['gear'] | null {
  const ways = keeper?.ways ?? null
  if (ways !== null && (ways.armed || line.tool === null)) {
    return ways.tool ?? line.tool
  }
  return !line.shot.goes && yard?.flames(walker, line.rescues) === true ? FLAME : line.tool
}
