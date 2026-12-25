import type { StarLight, SystemSpec } from '../systems'
import type { PairDisplay } from '../systems/pairDisplay'
import type { Galaxy } from '../galaxies/tracker'
import type { CloseScene } from './closeScene'
import type { FirstLightPose } from './opening'
import type { SingularityPose } from './bang/singularity'
import type { BangScene } from './sceneOpening'
import type { HabitabilityCache } from './planetOverlay'
import type { FormingRings } from './planets'
import type { Light } from './closeFrame'
import type { CloseBodyRig } from './closeBodyRig'
import type { StreakLook } from './finaleLook'
import type { GhzRing } from './ghzRing'
import type { CivScene } from './territoryScene'
import type { ImpactDrawSet } from './impactTypes'

export interface BodyMarker {
  x: number
  y: number
  r: number
  px?: number
  /* The other star of a pair marked as a whole. */
  twin?: BodyMarker
}

export interface SceneState {
  epoch: 'singularity' | 'inflation' | 'cosmos'
  time: number
  realTime: number
  showDarkMatter: boolean
  simTime?: number
  /* The player holds the sim. Its time alone does not tell: at slow clocks it stands between steps. */
  paused?: boolean
  halos?: ArrayLike<number>
  systemTime?: number
  labelStarId?: number
  focusStarId?: number
  selected?: BodyMarker
  hover?: BodyMarker
  ride?: BodyMarker
  planetMarks?: HabitabilityCache
  planetHighlight?: boolean
  singularity?: SingularityPose
  close?: CloseScene
  galaxies?: readonly Galaxy[]
  opening?: BangScene
  firstLight?: FirstLightPose
  darkAges?: boolean
  redshift?: number
  borderFade?: number
  streaks?: StreakLook
  twinkle?: number
  ghz?: GhzRing
  civ?: CivScene
  /* The watched host's impactors (LB-129): drawn with that system's planets. */
  impacts?: ImpactDrawSet
  /* The drawn systems' worlds with their own surfaces (app/systemWorlds.ts); without it they are drawn in their class's two tones. */
  worldRig?: (starId: number, planetIndex: number, light: Light, time: number) => CloseBodyRig | null
  /* The same for a giant alone with its disc. */
  loneRig?: (id: number, light: Light, time: number) => CloseBodyRig | null
}

export interface ActiveSystem {
  index: number
  id: number
  wx: number
  wy: number
  sysId: number
  sx: number
  sy: number
  dist: number
  /* The star's radius in world units and its own disc at the system view, which its swarm's plates are sized from. */
  radius: number
  base: number
  spec: SystemSpec
  full: SystemSpec
  light: StarLight
  mass: number
  pair: PairDisplay | null
  forming?: FormingRings | null
  /* The worlds that pass in front of the star now, a bit per slot (frontWorlds.ts). */
  over?: number
  /* The radius its star is drawn at, 0 where no bare star is. */
  starPx?: number
  /* Their pictures, by slot, asked for in the system's turn. */
  overRigs?: Map<number, CloseBodyRig | null>
}

export interface SystemRoster {
  slots: ActiveSystem[]
  count: number
}
