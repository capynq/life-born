import type { Screen } from '../../base/screen'
import type { Input } from '../../flight/input'
import { paintPlaces } from '../../flight/point/paintPlaces'
import { PLACES } from '../../flight/point/pointer.constants'
import { OUTREACH } from '../../flight/point/pointing.constants'
import type { Gear } from '../../gear/gear'
import { paintPointer } from '../../paint/pointer'
import { STAND } from '../belt.constants'
import type { RockScene } from './rockScene'

/* The left button on a great rock, with "Mouse control" off: his flame on what answers it, or into her with what he tows. It never walks him. */
export class RockGrip {
  constructor(private readonly at: RockScene, private readonly input: Input, private readonly gear: Gear) {}

  /* What a press would do where the pointer lies. */
  get now(): { flame: boolean; far: boolean } | null {
    const { input, at: { working, pointer, carry, fetcher, out }, at } = this
    if (input.mouse || !input.leads || !out || fetcher.has || working.on !== null) {
      return null
    }
    const thing = working.at(pointer)?.target ?? null
    if (thing !== null) {
      return { flame: true, far: !working.near(thing) }
    }
    return carry.behind.length > 0 && at.atShip(pointer) ? { flame: false, far: !at.byShip } : null
  }

  /* True when the button has just gone down for his flame; what he tows goes into her at once. */
  presses(): boolean {
    const { now } = this
    if (now === null || !this.input.grip() || now.far) {
      return false
    }
    if (!now.flame) {
      this.gear.habit.did('mouse')
      this.at.carry.set()
    }
    return now.flame
  }

  paint(s: Screen): void {
    const { now, input, at: { working, at, ground: { plan: { dock } }, out, carry, byShip, t } } = this
    const does = now === null || now.far ? null : now.flame ? 'flame' : 'open'
    if (!input.mouse && out && carry.behind.length > 0 && byShip) {
      const her = { x: at.x + dock.x, y: at.y + dock.y - STAND.up, r: PLACES.her }
      paintPlaces(s, [her], does === 'open' ? her : null, t, 1)
    }
    if (input.seen) {
      const burns = working.on !== null && input.grips
      paintPointer(s, input.mx, input.my, input.held || input.grips, input.shows * (now?.far === true ? OUTREACH.cross : 1), burns ? 'flame' : (does ?? 'cross'))
    }
  }
}
