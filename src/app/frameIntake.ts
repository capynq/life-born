import { Kind } from '../sim/bodies'
import { rotationNow, type Rotation } from '../systems/spin'
import { FrameClock } from '../render/frameClock'
import { worldSecondsOf, type PacedFrame } from './visualClock'
import { ImagedPositions } from '../render/period'
import type { PickView } from '../render/pick'
import { snapshotForPick } from '../render/pickSnapshot'
import type { BodyView } from '../render/view'
import { PairBook, type OwnView } from './pairBook'
import { indexOfId } from '../ui/selection'
import type { CosmicClock } from '../ui/timeScale'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'

export const EMPTY_VIEW: BodyView = {
  count: 0,
  kind: new Uint8Array(0),
  x: new Float64Array(0),
  y: new Float64Array(0),
  radius: new Float64Array(0),
}

export interface DrawnFrame {
  pick: PickView
  at: number
  systemTime: number
}

export interface RenderedFrame {
  view: OwnView
  epochTime: number
  alpha: number
}

export function clockOf(frame: (PacedFrame & { time: number; epochTime: number }) | null): CosmicClock {
  if (frame === null) {
    return { time: 0, epochTime: 0 }
  }
  const world = worldSecondsOf(frame)
  return { time: frame.time + (world - frame.epochTime), epochTime: world }
}

function viewOf(frame: FrameData, xs: Float64Array, ys: Float64Array): OwnView {
  return {
    count: frame.count,
    kind: frame.kind,
    x: xs,
    y: ys,
    radius: frame.radius,
    mass: frame.mass,
    id: frame.id,
    flags: frame.flags,
    age: frame.age,
    life: frame.life,
    sysId: frame.sysId,
    sysMask: frame.sysMask,
    sysCut: frame.sysCut,
    sysForming: frame.sysForming,
    sysTraits: frame.sysTraits,
    sysCeiling: frame.sysCeiling,
    originMass: frame.originMass,
    hand: frame.hand,
    sysHit: frame.sysHit,
    sysBornAt: frame.sysBornAt,
    pairStage: frame.pairStage,
    pairMassA: frame.pairMassA,
    pairMassB: frame.pairMassB,
    pairSep: frame.pairSep,
    rot: frame.rot,
    rotAge: frame.rotAge,
    feed: frame.feed,
    holeJet: frame.holeJet,
    holeState: frame.holeState,
    progenitor: frame.progenitor,
    rogueIdx: frame.rogueIdx,
  }
}

export interface HoleFeedReading {
  lambda: number
  sense: number
  jet: boolean
}

/* The page side of a worker frame. The client keeps the latest frame and recycles the previous one's buffers, so nothing here keeps frame arrays: the clock copies positions and `drawn` is an owned snapshot. Lookups read `client.latest` live. */
export class FrameIntake {
  readonly clock = new FrameClock()
  readonly pairs = new PairBook()
  drawn: DrawnFrame | null = null
  private readonly client: Pick<SimClient, 'latest' | 'onFrame'>
  private readonly images = new ImagedPositions()

  /* `onFirst` hears of the first frame drawn, and is let go. */
  constructor(client: Pick<SimClient, 'latest' | 'onFrame'>, private onFirst?: () => void) {
    this.client = client
    client.onFrame = (frame) => {
      this.clock.push(frame)
    }
  }

  render(frame: FrameData, at: number, cameraX: number, cameraY: number): RenderedFrame {
    const sample = this.clock.sample(at)
    const live = sample !== null && sample.count === frame.count
    const xs = sample !== null && live ? sample.x : frame.x
    const ys = sample !== null && live ? sample.y : frame.y
    const epochTime = sample !== null && live ? sample.epochTime : frame.epochTime
    const alpha = sample !== null && live ? sample.alpha : 1
    /* Always the page's own copy, as the pairs are moved in it. */
    this.images.take(frame.count, xs, ys, cameraX, cameraY, frame.period)
    return { view: viewOf(frame, this.images.x, this.images.y), epochTime, alpha }
  }

  noteDrawn(view: BodyView, frame: FrameData, at: number, systemTime: number, selectGas: boolean): void {
    const first = this.drawn === null
    this.drawn = { pick: { ...snapshotForPick(view, frame), selectGas }, at, systemTime }
    if (first) {
      this.onFirst?.()
      this.onFirst = undefined
    }
  }

  massOf(id: number): number | undefined {
    const frame = this.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 ? frame.mass[index] : undefined
  }

  holeStateOf(id: number): number | undefined {
    const frame = this.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 ? frame.holeState[index] : undefined
  }

  /* A pair body holds one rotation for both stars; pass a component's mass (pairMassA or pairMassB) to read that star, as the map draws each by its own mass. */
  rotationOf(id: number, mass?: number): Rotation | undefined {
    const frame = this.client.latest
    const i = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && i >= 0 ? rotationNow(frame.kind[i], mass ?? frame.mass[i], frame.age[i], frame.life[i], frame.rot[i], frame.rotAge[i]) : undefined
  }

  holeFeedOf(id: number): HoleFeedReading | undefined {
    const frame = this.client.latest
    const i = frame ? indexOfId(frame.id, frame.count, id) : -1
    if (!frame || i < 0 || frame.kind[i] !== Kind.BlackHole) {
      return undefined
    }
    return { lambda: Math.abs(frame.feed[i]), sense: frame.feed[i] < 0 ? -1 : 1, jet: frame.holeJet[i] === 1 }
  }

  blackHoleMassOf(id: number): number | undefined {
    const frame = this.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, id) : -1
    return frame && index >= 0 && frame.kind[index] === Kind.BlackHole ? frame.mass[index] : undefined
  }
}
