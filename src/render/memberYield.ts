import { hash32 } from '../sim/rng'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { YIELD_BRIGHT_MASS, YIELD_GREAT, YIELD_GREAT_MASS, YIELD_HOT, YIELD_KEEP_PX, YIELD_SALT } from './galaxyForm.constants'
import type { SceneState } from './sceneState'

/* Where a painted form lies on screen, an ellipse of long radius r, and the share of what is there that stands back for it. */
export interface PaintArea {
  x: number
  y: number
  r: number
  q: number
  angle: number
  share: number
}

/* Member stars yield to their galaxy's painted form (beauty for scale, real when close): while a form is painted at share a, about a of its member stars stand back for it (a bright one stays as one dim pixel), the rest are drawn as they are. A star that is focused, labelled, marked (selected, hovered, ridden) or under a civilisation's crown never yields. Picking reads the bodies, not these pixels, so it still hits the real stars. */
export class MemberYield {
  private areas: readonly PaintArea[] = []
  private readonly keepX: number[] = []
  private readonly keepY: number[] = []
  private focus: number | undefined
  private label: number | undefined
  private shares: ReadonlyMap<number, number> = new Map()

  begin(shares: ReadonlyMap<number, number>, state: SceneState, camera: Camera, areas: readonly PaintArea[] = []): void {
    this.shares = shares
    this.areas = areas
    this.focus = state.focusStarId
    this.label = state.labelStarId
    this.keepX.length = 0
    this.keepY.length = 0
    for (const m of [state.selected, state.hover, state.ride]) {
      if (m !== undefined) {
        this.keepX.push(camera.worldToScreenX(m.x))
        this.keepY.push(camera.worldToScreenY(m.y))
      }
    }
    const crowns = state.civ?.crowns
    if (crowns !== undefined) {
      for (let o = 0; o + 1 < crowns.length; o += 3) {
        this.keepX.push(crowns[o])
        this.keepY.push(crowns[o + 1])
      }
    }
  }

  /* 0: draw the star as today; 1: one dim pixel; 2: skip it. */
  modeOf(starId: number, sx: number, sy: number, mass: number): number {
    return this.standsBack(this.shares.get(starId), starId, sx, sy) ? (mass < YIELD_BRIGHT_MASS ? 2 : 1) : 0
  }

  /* Whether a dead star of a galaxy is left to its paint, by the same share as its living ones. */
  hidesRemnant(id: number, sx: number, sy: number): boolean {
    return this.standsBack(this.shares.get(id), id, sx, sy)
  }

  /* Whether a lost world, which belongs to no galaxy, is left to the paint it is seen against. */
  hidesLost(id: number, sx: number, sy: number): boolean {
    let share = 0
    for (const { x, y, r, q, angle, share: here } of this.areas) {
      const dx = sx - x
      const dy = sy - y
      const along = dx * Math.cos(angle) + dy * Math.sin(angle)
      const across = (dy * Math.cos(angle) - dx * Math.sin(angle)) / q
      if (here > share && along * along + across * across < r * r) {
        share = here
      }
    }
    return this.standsBack(share, id, sx, sy)
  }

  private standsBack(share: number | undefined, id: number, sx: number, sy: number): boolean {
    if (share === undefined || share <= hash32(id >>> 0, YIELD_SALT) / 4294967296 || id === this.focus || id === this.label) {
      return false
    }
    for (let k = 0; k < this.keepX.length; k++) {
      if (Math.abs(this.keepX[k] - sx) <= YIELD_KEEP_PX && Math.abs(this.keepY[k] - sy) <= YIELD_KEEP_PX) {
        return false
      }
    }
    return true
  }

  drawDim(fb: Framebuffer, sx: number, sy: number, mass: number): void {
    fb.set(Math.floor(sx), Math.floor(sy), mass >= YIELD_GREAT_MASS ? YIELD_GREAT : YIELD_HOT)
  }
}
