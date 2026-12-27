import type { Hands } from '../../hands/hands'
import { toolDeed, type ToolDeed } from '../../hands/press/tool'
import { ROW } from '../../gear/pieces.constants'
import type { Cue } from '../cue'
import { NUMBERS } from '../hints.constants'
import { signOf } from '../manner'

/* A tip names F only where F does it with the tool he holds; else first the number of the one that would do it; and where none would, there is no tip. `look`: the way he will have turned by then. */
export function byTool(h: Hands, cue: Cue, is: (deed: ToolDeed) => boolean, look?: number): Cue | null {
  const does = (): boolean => is(toolDeed(h, look))
  if (does()) {
    return cue
  }
  const n = ROW.findIndex((_, k) => h.gear.trying(k, does) === true)
  return n < 0 ? null : { ...cue, first: { key: NUMBERS[n], sign: signOf({ chosen: h.gear.at(ROW[n]) }) } }
}
