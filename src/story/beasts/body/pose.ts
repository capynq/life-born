/* How a beast holds itself in one moment. Shares run from 0 to 1. */
export interface Pose {
  /* Where it looks, as an angle on the picture: 0 to the right, a quarter turn to the viewer. */
  yaw: number
  /* Where in a stride it is, how much it goes, and how much of that is a run. */
  phase: number
  going: number
  run: number
  /* Its head from up to the grass, and turned aside, in radians. */
  low: number
  look: number
  /* Lying down; crouched to stalk; knocked over on its side. */
  lies: number
  crouch: number
  fallen: number
  /* Its ears laid back and the hair up along its nape. */
  hackles: number
  /* Its tail from side to side, -1 to 1; its breath; its jaw as it chews. */
  wag: number
  breath: number
  chews: number
  blinks: boolean
  young: boolean
  /* It wears his cloth. */
  tied: boolean
}

export const poseOf = (some: Partial<Pose> = {}): Pose => ({ yaw: 0.3, phase: 0, going: 0, run: 0, low: 0, look: 0, lies: 0, crouch: 0, fallen: 0, hackles: 0, wag: 0, breath: 0, chews: 0, blinks: false, young: false, tied: false, ...some })
