import { FLIGHT_MIN_MS } from '../render/camera'
import type { CloseBody } from '../render/closeup'
import type { CloseScene } from '../render/closeScene'
import type { ProbeSample, ProbeStats } from '../render/followProbe'

export type Focus =
  | { kind: 'star'; id: number }
  | { kind: 'body'; body: CloseBody }
  | { kind: 'galaxy'; uid: number }
  | { kind: 'place'; x: number; y: number; scale: number }

export interface FlightJob {
  from: Focus | null
  to: Focus
  zoom: number
  arrive: 'follow' | 'close' | 'family' | 'return' | 'place'
  swap: CloseBody | null
}

export interface SelectionSnapshot {
  star: number | null
  planet: string | null
  following: boolean
  galaxy: number | null
}

export interface PlanetSel {
  index: number
  name: string
  moon: number | null
}

export interface FollowProbe {
  wanted: number
  mode: 'star' | 'planet' | 'galaxy'
  from: number
  samples: ProbeSample[]
  resolve: (stats: ProbeStats) => void
}

/* Camera, selection and close-up state that both the page controllers and the frame loop read and write. It is shared by reference, so a write in one is seen by the other at once; the camera and selection split will dissolve it into their controllers. */
export interface LoopState {
  planetSel: PlanetSel | null
  bangAt: number | null
  closeBody: CloseBody | null
  closeGoal: CloseBody | null
  closeTurn: number
  attached: Focus | null
  followSpanMs: number
  transferUntil: number
  focusScreen: { x: number; y: number } | null
  lastTouchAt: number
  probe: FollowProbe | null
  shownClose: CloseScene | null
  pointer: { x: number; y: number } | null
  job: FlightJob | null
}

export function createLoopState(): LoopState {
  return {
    planetSel: null,
    bangAt: null,
    closeBody: null,
    closeGoal: null,
    closeTurn: 0,
    attached: null,
    followSpanMs: FLIGHT_MIN_MS,
    transferUntil: 0,
    focusScreen: null,
    lastTouchAt: -Infinity,
    probe: null,
    shownClose: null,
    pointer: null,
    job: null,
  }
}
