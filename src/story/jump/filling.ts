import type { Screen } from '../base/screen'
import { PLACE } from '../map/map.constants'
import type { Light } from '../map/stars/reach'
import { inkOf } from '../map/suns'
import type { Pose } from '../paint/shipPaint'
import type { FlightScene } from '../play/flightScene'
import { Charge } from './charge'
import { BREATH_S } from './jump.constants'
import type { JumpLook, Leaving } from './look/jumpLook'

/* She fills with light for a star. Full, she holds her breath, and then nothing calls her back. */
export class Filling {
  readonly charge: Charge
  /* The star she is full for. */
  bound: Light | null = null
  /* How it stands on the picture. */
  readonly moment: Leaving

  constructor(private readonly look: JumpLook, private readonly calm: boolean, private readonly home: Light) {
    this.charge = new Charge(calm)
    this.moment = { x: 0, y: 0, way: 0, len: PLACE.length, t: -BREATH_S, clock: 0, ink: inkOf(home), seed: 0, share: 0, drawn: 0 }
  }

  /* `held`: the open star held on to. True when she goes. */
  step(dt: number, held: Light | null, fuel: number): boolean {
    const { charge, moment, home } = this
    const on = this.bound ?? held
    moment.clock += dt
    if (this.bound !== null) {
      moment.t += dt
    }
    if (charge.step(dt, on, fuel)) {
      this.bound = on
    }
    Object.assign(moment, { share: charge.share, drawn: charge.drawn, seed: (home.id * 31 + (charge.to?.id ?? 0)) & 0xffff })
    return this.bound !== null && (this.calm || moment.t >= 0)
  }

  /* She among all that lies round her, and what the light in her does to it, until space has swung to rest. */
  paint(s: Screen, nowS: number, scene: FlightScene): void {
    const { look: { leaving }, moment, charge } = this
    const pose: Pose = scene.pose
    if (charge.share === 0 && charge.drawn === 0) {
      scene.outside(s, nowS)
      return
    }
    Object.assign(moment, { x: pose.x, y: pose.y, way: pose.heading, len: pose.len })
    leaving.her(pose, moment)
    scene.outside(s, nowS, () => leaving.under(s, moment, pose))
    leaving.over(s, moment, pose)
  }
}
