import type { StarLight, SystemSpec } from '../systems'
import type { PairDisplay } from '../systems/pairDisplay'
import type { Galaxy } from '../galaxies/tracker'
import type { SingularityLook } from './bangFx'
import type { CloseScene } from './closeScene'
import type { FirstLightPose, OpeningLook } from './opening'
import type { HabitabilityCache } from './planetOverlay'
import type { FormingRings, LabelCandidate } from './planets'
import type { StreakLook } from './finaleLook'
import type { GhzRing } from './ghzRing'
import type { CivScene } from './territory'

export interface BodyMarker {
  x: number
  y: number
  r: number
  px?: number
}

export interface SceneState {
  epoch: 'singularity' | 'inflation' | 'cosmos'
  time: number
  realTime: number
  showDarkMatter: boolean
  simTime?: number
  halos?: ArrayLike<number>
  systemTime?: number
  labelStarId?: number
  focusStarId?: number
  selected?: BodyMarker
  hover?: BodyMarker
  ride?: BodyMarker
  planetMarks?: HabitabilityCache
  planetHighlight?: boolean
  singularity?: SingularityLook
  close?: CloseScene
  galaxies?: readonly Galaxy[]
  opening?: OpeningLook
  firstLight?: FirstLightPose
  darkAges?: boolean
  redshift?: number
  borderFade?: number
  tint?: ReadonlySet<number>
  streaks?: StreakLook
  twinkle?: number
  ghz?: GhzRing
  civ?: CivScene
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
  spec: SystemSpec
  full: SystemSpec
  light: StarLight
  mass: number
  pair: PairDisplay | null
  forming?: FormingRings | null
}

export interface SystemRoster {
  slots: ActiveSystem[]
  count: number
  labels: LabelCandidate[]
}
