import type { SurfaceLayer } from '../surface/overlay'
import type { Climate, Surface } from '../surface/types'

export interface FrameKey {
  surface: Surface
  climate: Climate | undefined
  layers: readonly SurfaceLayer[] | undefined
  body: number
  axial: number
  R: number
  half: number
  rot: number
  /* The step the winds of a cloud deck have reached (relief/deckDrift.ts); 0 for solid ground. */
  drift: number
  angle: number
  season: number
  /* The step the clouds have reached; -1 without clouds. */
  cloud: number
  overlay: number
  level: number
  code: Uint8Array
  phaseX: number
  phaseY: number
  compAngle: number
  compAmt: number
  dim: number
  world: number
  /* The stamp of its towns' lights (render/towns). */
  towns: number
  /* The stamp of a colony on it (render/colonies). */
  colony: number
  /* The stamp of the world's ground or deck (LB-134), which sharpens over a few draws. */
  ground: number
}

export function sameKey(a: FrameKey | null, b: FrameKey): boolean {
  return (
    a !== null &&
    a.surface === b.surface &&
    a.climate === b.climate &&
    a.layers === b.layers &&
    a.body === b.body &&
    a.axial === b.axial &&
    a.R === b.R &&
    a.half === b.half &&
    a.rot === b.rot &&
    a.drift === b.drift &&
    a.angle === b.angle &&
    a.season === b.season &&
    a.cloud === b.cloud &&
    a.overlay === b.overlay &&
    a.level === b.level &&
    a.code === b.code &&
    a.phaseX === b.phaseX &&
    a.phaseY === b.phaseY &&
    a.compAngle === b.compAngle &&
    a.compAmt === b.compAmt &&
    a.dim === b.dim &&
    a.world === b.world &&
    a.towns === b.towns &&
    a.colony === b.colony &&
    a.ground === b.ground
  )
}

/* Whether two pictures stand on the same shaded ground: they differ at most in what is painted on it. */
export function sameGround(a: FrameKey | null, b: FrameKey): boolean {
  return a !== null && (a.world === 0) === (b.world === 0) && sameKey(a, { ...b, world: a.world, towns: a.towns, colony: a.colony })
}
