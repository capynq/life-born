import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { BangShow } from '../../render/bang/bangShow'
import type { FrameData } from '../../worker/protocol'
import type { SkyView } from '../sky/view'
import { Fire } from './fire'
import { EMBERS, FIRE } from './start.constants'

/* The game's own Big Bang, laid over Story's picture. */
export class Burst {
  private show: BangShow | null
  private readonly fire = new Fire()

  constructor(roll: number, private readonly calm: boolean) {
    this.show = new BangShow(roll)
  }

  /* The first frame of the new universe: its matter tears the fire. */
  meet(frame: FrameData, ahead: number): void {
    this.show?.meet(frame, ahead)
  }

  paint(s: Screen, view: SkyView, age: number): void {
    if (this.show === null || age >= EMBERS.to) {
      this.show = null
      return
    }
    const { fire, show } = this
    const box = view.box / FIRE.cell
    fire.step(s, 1 - smooth(EMBERS.from, EMBERS.to, age), (fb) => {
      const { width: w, height: h } = fb
      show.under(fb, { w, h, ox: s.w / 2 / FIRE.cell - view.u * box, oy: s.h / 2 / FIRE.cell - view.v * box, box }, age, this.calm)
    })
    fire.lay(s, age <= EMBERS.from)
  }
}
