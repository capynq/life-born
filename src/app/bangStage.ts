import type { Camera } from '../render/camera'
import { BangFx } from '../render/bangFx'
import { MATTER } from '../render/bang/bang.constants'
import { freshRollKey, rollOf } from '../render/bang/bangRoll'
import { BangShow } from '../render/bang/bangShow'
import { BangClock } from '../render/bang/bangTime'
import { bangTiles } from '../render/bang/bangTiles'
import type { SingularityPose } from '../render/bang/singularity'
import { nearImage } from '../render/period'
import type { BangScene } from '../render/sceneOpening'
import type { SpeedControl } from '../ui/speed'
import type { FrameData } from '../worker/protocol'
import { BangHold } from './bangHold'
import { BANG_HOLD } from './bangHold.constants'
import { AWAY_S, FRESH_UNDER_S, HOVER_EASE_S, HOVER_STEP_CAP_S, PRESS_BAKE_MS, ROLL_PARAM, WAIT_BAKE_MS } from './bangStage.constants'

export function rollKeyFrom(search: string): number {
  const raw = new URLSearchParams(search).get(ROLL_PARAM)
  const key = raw === null || raw.trim() === '' ? Number.NaN : Number(raw)
  return Number.isInteger(key) && key >= 0 ? key : freshRollKey()
}

type BangFrame = Pick<FrameData, 'epoch' | 'epochTime' | 'count' | 'x' | 'y' | 'vx' | 'vy' | 'mass' | 'period'>

/* This page's one Big Bang, from the waiting point to the last ripple: its draw, its clock, the press and the hold of the world's clock. The show is dropped once nothing of it is left. */
export class BangStage {
  readonly fx: BangFx
  readonly hold: BangHold
  private show: BangShow | null
  private clock: BangClock | null = null
  private wallS = Number.NaN
  private hover = 0
  private paused = false
  private toX = 0
  private toY = 0

  constructor(readonly key: number, speed: Pick<SpeedControl, 'effective' | 'pickCount'>, private readonly bangsAlone = false) {
    const roll = rollOf(key)
    this.fx = new BangFx(roll.gatherS * 1000, roll.darkS * 1000, () => bangTiles.whole)
    this.show = new BangShow(key)
    this.hold = new BangHold(speed, () => this.playing)
  }

  /* The show's own seconds since the burst, or null before it and once it is over. */
  get age(): number | null {
    return this.show === null ? null : (this.clock?.age ?? null)
  }

  /* The world's clock was told to stand at the last tick, so a press cannot bring the bang yet. */
  get worldPaused(): boolean {
    return this.paused
  }

  private get playing(): boolean {
    return this.clock === null ? this.bangsAlone || this.fx.called : this.clock.age < BANG_HOLD.untilS
  }

  /* Once a tick, before the picture is composed. `rate` is what the world's clock is told now, 0 while paused. */
  step(frame: BangFrame | null, wallS: number, rate: number): void {
    const away = wallS - this.wallS > AWAY_S
    this.wallS = wallS
    this.paused = rate === 0
    if (this.show === null) {
      return
    }
    if (frame === null || frame.epoch !== 'cosmos') {
      this.bake()
      return
    }
    if (this.clock === null) {
      const from = frame.epochTime < FRESH_UNDER_S ? 0 : frame.epochTime
      this.clock = new BangClock(from)
      if (this.show.shows(from)) {
        this.show.meet(frame, Math.max(0, MATTER.aheadS - from))
      }
    }
    this.clock.step(wallS, rate, rate === 0)
    if (away && rate > 0 && frame.epochTime > this.clock.age) {
      this.clock.age = frame.epochTime
    }
    if (!this.show.shows(this.clock.age)) {
      this.show = null
    }
  }

  private bake(): void {
    bangTiles.step(this.fx.pressed ? PRESS_BAKE_MS : WAIT_BAKE_MS)
  }

  point(at: number, over: boolean, pointer: { x: number; y: number } | null, camera: Camera, dt: number, calm: boolean): SingularityPose {
    this.hover += ((over ? 1 : 0) - this.hover) * (1 - Math.exp(-Math.min(HOVER_STEP_CAP_S, Math.max(0, dt)) / HOVER_EASE_S))
    if (over && pointer !== null) {
      this.toX = pointer.x
      this.toY = pointer.y
    }
    /* A paused world cannot take the bang: the point stays where it waits, not gathered into the dark. */
    return { x: camera.worldToScreenX(0), y: camera.worldToScreenY(0), t: at / 1000, hover: this.hover, toX: this.toX, toY: this.toY, gather: this.paused ? 0 : this.fx.gathered(at), calm }
  }

  scene(camera: Camera, calm: boolean): BangScene | undefined {
    const age = this.age
    if (this.show === null || age === null) {
      return undefined
    }
    const { period, viewW: w, viewH: h } = camera
    return { show: this.show, age, calm, view: { w, h, ox: camera.worldToScreenX(nearImage(0, camera.x, period)), oy: camera.worldToScreenY(nearImage(0, camera.y, period)), box: period * camera.zoom } }
  }
}
