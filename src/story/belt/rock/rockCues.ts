import type { Act, Cue } from '../../hints/cue'
import { STAND } from '../belt.constants'
import { CUES } from './rock.constants'
import type { RockScene } from './rockScene'

/* What can be done now on a great rock, each beside the thing it is about. */
export function rockCues(at: RockScene): readonly Cue[] {
  const { walker, carry, fetcher, hands, working, pieces, perils, cord } = at
  const { x: X, y: Y } = at.at
  const m = walker.middle
  const { dock } = at.ground.plan
  const cue = (act: Act, x: number, y: number): Cue => ({ act, x: X + x, y: Y + y })
  const home: Partial<Cue> = { far: !at.byShip, off: Math.abs(dock.x - m.x), way: 'beside' }
  if (perils.warns && !fetcher.has && !cord.aloft) {
    return [{ ...cue('cling', m.x, m.y - CUES.him), need: 'now' }]
  }
  if (walker.bound || hands.pull !== null || fetcher.has || working.on !== null) {
    return []
  }
  if (cord.aloft) {
    return Math.hypot(m.x - cord.tied.x, m.y - cord.tied.y) > CUES.hauls ? [cue('haul', dock.x, dock.y - STAND.up - 10)] : []
  }
  const out: Cue[] = []
  if (pieces.all.some((p) => Math.abs(p.x - m.x) < CUES.near)) {
    out.push(cue('spring', m.x, m.y - CUES.him))
  }
  if (carry.behind.length > 0) {
    out.push({ ...cue('stow', dock.x, dock.y - STAND.up - 10), ...home })
  }
  const thing = at.slips ?? at.nearest(CUES.near)
  if (thing !== null) {
    out.push({ ...cue('melt', thing.at.col, thing.at.row - CUES.over), far: !working.near(thing), off: Math.hypot(thing.at.col - m.x, thing.at.row - m.y) })
  }
  if (at.slips === null && carry.behind.length === 0 && Math.abs(m.x - dock.x) < CUES.ship) {
    out.push({ ...cue('aboard', dock.x, dock.y - STAND.up - 10), ...home })
  }
  return out
}
