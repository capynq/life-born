import type { Screen } from '../base/screen'
import type { Pose } from '../paint/shipPaint'
import type { JumpLook, JumpMoment } from './look/jumpLook'

/* She comes out at a star. It begins in the leap and goes on while she falls toward the sun. */
export class Coming {
  constructor(private readonly look: JumpLook, readonly at: JumpMoment) {}

  step(dt: number): void {
    this.at.t += dt
    this.at.clock += dt
  }

  her(pose: Pose): void {
    this.look.arriving.her(pose, this.at)
  }

  under(s: Screen, pose: Pose): void {
    this.look.arriving.under(s, this.at, pose)
  }

  over(s: Screen, pose: Pose): void {
    this.look.arriving.over(s, this.at, pose)
  }
}
