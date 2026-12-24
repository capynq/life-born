import { ART_SCALE } from '../config'
import { smoothstep, type Camera } from '../render/camera'
import { VIEW_ROOM } from './viewRoom.constants'

export interface ViewRoomDeps {
  camera: Pick<Camera, 'viewH' | 'holdRoom'>
  /* The opening, the finale and a hidden UI use the whole screen. */
  whole: () => boolean
  still: () => boolean
  selected: () => boolean
}

/* The one owner of the part of the screen a card leaves free: it holds the covered bottom edge in CSS pixels and gives the camera, once a tick, the eased rows that move the view's centre and the settled rows that size its fits. */
export class ViewRoom {
  private asked = 0
  private last = VIEW_ROOM.firstCoverCss
  private expecting = false
  private expectedAt: number | null = null
  private waited = 0
  private from = 0
  private to = 0
  private now = 0
  private since = 0
  private readonly d: ViewRoomDeps

  constructor(deps: ViewRoomDeps) {
    this.d = deps
  }

  /* The CSS pixels the card takes above the bottom bar, its gap included; 0 when it closes. The bar itself is not counted. */
  coverBottom(cssPx: number): void {
    this.expecting = false
    this.asked = cssPx >= VIEW_ROOM.minCssPx ? cssPx : 0
    if (this.asked > 0) {
      this.last = this.asked
    }
  }

  /* Something was just selected and its card is not up yet: the fits taken before the card has measured itself are sized for the cover it will have, the last one seen. */
  expect(): void {
    if (this.asked > 0) {
      return
    }
    this.asked = this.last
    this.expecting = true
    this.expectedAt = null
    this.waited = 0
    this.give(this.rows())
  }

  step(at: number): void {
    const { still, selected } = this.d
    if (this.expecting) {
      this.expectedAt ??= at
      this.waited++
      if (!selected() || (at - this.expectedAt > VIEW_ROOM.expectMs && this.waited > VIEW_ROOM.expectTicks)) {
        this.expecting = false
        this.asked = 0
      }
    }
    const rows = this.rows()
    if (rows !== this.to) {
      this.from = this.now
      this.to = rows
      this.since = at
    }
    const t = still() ? 1 : (at - this.since) / VIEW_ROOM.easeMs
    this.now = t >= 1 ? this.to : this.from + (this.to - this.from) * smoothstep(t)
    this.give(this.to)
  }

  private give(settled: number): void {
    this.d.camera.holdRoom(this.now, settled)
  }

  private rows(): number {
    const { camera, whole } = this.d
    return whole() ? 0 : Math.min(this.asked / ART_SCALE, camera.viewH * VIEW_ROOM.maxShare)
  }
}
