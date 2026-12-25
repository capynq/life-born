import type { RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Pose } from '../../paint/shipPaint'

/* Where a jump stands: the place on the picture where she goes, is, or comes out, the way she takes, and how long she is there, in cells. */
export interface JumpMoment {
  x: number
  y: number
  way: number
  len: number
  /* Seconds since she went, or came out; below 0 before it. */
  t: number
  /* Seconds that only run on. */
  clock: number
  /* The light of the star there. */
  ink: RGB
  /* Another one for each jump, so that no two are alike. */
  seed: number
}

export interface Leaving extends JumpMoment {
  /* How full of light she is, 0 to 1. */
  share: number
  /* How far space is drawn to her: it follows `share`, and swings past its rest when she is let go. */
  drawn: number
}

export interface UnderWay extends JumpMoment {
  /* How fast she goes, 0 to 1. */
  pace: number
}

/* One stage of a jump: how she herself stands in it, what is painted over the sky before her, and what after her. */
export interface JumpStage<M extends JumpMoment> {
  her(pose: Pose, m: M): void
  under(s: Screen, m: M, pose: Pose): void
  over(s: Screen, m: M, pose: Pose): void
}

/* What a heart makes of a jump. When she goes and how fast is not its concern. */
export interface JumpLook {
  leaving: JumpStage<Leaving>
  underWay: JumpStage<UnderWay>
  arriving: JumpStage<JumpMoment>
}
