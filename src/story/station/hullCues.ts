import type { Act, Cue } from '../hints/cue'
import type { StationScene } from './stationScene'
import { atGap } from './feats'
import { CUE } from './view/view.constants'
import { DOCK } from './walk/walk.constants'

/* What can be done now on a dark station, each beside the thing it is about. */
export class HullCues {
  constructor(private readonly at: StationScene) {}

  all(): readonly Cue[] {
    const { walker, carry, fetcher, eyes, hands } = this.at
    if (walker.bound || hands.pull !== null || walker.body.mode !== 'stand' || fetcher.has || (eyes.z > 1 && eyes.z < 2)) {
      return []
    }
    const m = walker.middle
    const out: Cue[] = []
    const thing = this.at.lying.near(m, CUE.near)
    if (thing !== null) {
      out.push(this.cue('take', thing.x, thing.y - CUE.over))
    }
    if (Math.abs(m.x - DOCK.x) < CUE.ship) {
      out.push(this.cue(carry.behind.length > 0 ? 'stow' : 'aboard', DOCK.x, DOCK.y - DOCK.len / 2 - CUE.over))
    }
    if (!walker.inside) {
      out.push(this.cue(atGap(walker.body) ? 'over' : 'spring', m.x, m.y - CUE.him))
    }
    return out
  }

  private cue(act: Act, x: number, y: number): Cue {
    const { x: sx, y: sy } = this.at.onPicture(x, y)
    return { act, x: sx, y: sy }
  }
}
