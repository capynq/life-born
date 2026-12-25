import { smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { BangShow } from '../../render/bang/bangShow'
import { rollOf } from '../../render/bang/bangRoll'
import { bangTiles } from '../../render/bang/bangTiles'
import type { SingularityPose } from '../../render/bang/singularity'
import { BangFx, SINGULARITY_REACH_ART } from '../../render/bangFx'
import { Camera } from '../../render/camera'
import { Starfield } from '../../render/background'
import { drawWaiting } from '../../render/sceneOpening'
import type { FrameData } from '../../worker/protocol'
import type { SkyView } from '../sky/view'
import { Fire } from './fire'
import { Plate } from './plate'
import { EMBERS, FIRE, POINT, TILES_MS } from './start.constants'

/* The Singularity that waits, the press, and the game's own Big Bang, laid over Story's picture. */
export class Burst {
  readonly fx: BangFx
  private show: BangShow | null
  private readonly plate = new Plate()
  private readonly fire = new Fire()
  private readonly far: Starfield
  private readonly still = new Camera()
  private readonly point: SingularityPose = { x: 0, y: 0, t: 0, hover: 0, toX: 0, toY: 0, gather: 0, calm: false }

  constructor(seed: number, roll: number, private readonly calm: boolean) {
    const { gatherS, darkS } = rollOf(roll)
    this.fx = new BangFx(gatherS * 1000, darkS * 1000, () => bangTiles.whole)
    this.show = new BangShow(roll)
    this.far = new Starfield(seed)
  }

  /* The tiles of the plasma are made a slice a frame until they are whole. */
  bake(): void {
    if (!bangTiles.whole) {
      bangTiles.step(TILES_MS)
    }
  }

  wait(s: Screen, dt: number, nowS: number, x: number, y: number, seen: boolean): void {
    const { point: p, plate } = this
    const over = seen && Math.hypot(x - s.w / 2, y - s.h / 2) < Math.max(POINT.reach, SINGULARITY_REACH_ART)
    p.x = s.w / 2
    p.y = s.h / 2
    p.t = nowS
    p.hover += ((over ? 1 : 0) - p.hover) * Math.min(1, dt * POINT.eager)
    p.toX = x
    p.toY = y
    p.gather = this.fx.gathered(nowS * 1000)
    p.calm = this.calm
    plate.clear(s)
    this.far.draw(plate.fb, this.still, nowS)
    drawWaiting(plate.fb, p)
    plate.lay(s)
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
