import { hash32 } from '../sim/rng'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { YIELD_BRIGHT_MASS, YIELD_COOL, YIELD_FAINT_MASS, YIELD_FAINT_SKIP, YIELD_HOT, YIELD_KEEP_PX, YIELD_SALT } from './galaxyForm.constants'
import type { SceneState } from './sceneState'

/* Member stars yield to their galaxy's painted form (beauty for scale, real when close): while a form is painted at share a, about a of its member stars are drawn as one dim pixel (the faintest skipped once the paint is nearly whole), the rest as today. A star that is focused, labelled, marked (selected, hovered, ridden) or under a civilisation's crown never yields. Picking reads the bodies, not these pixels, so it still hits the real stars. */
export class MemberYield {
  private readonly keepX: number[] = []
  private readonly keepY: number[] = []
  private focus: number | undefined
  private label: number | undefined
  private shares: ReadonlyMap<number, number> = new Map()

  begin(shares: ReadonlyMap<number, number>, state: SceneState, camera: Camera): void {
    this.shares = shares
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
    if (this.shares.size === 0 || starId === this.focus || starId === this.label) {
      return 0
    }
    const share = this.shares.get(starId)
    if (share === undefined || share <= hash32(starId >>> 0, YIELD_SALT) / 4294967296) {
      return 0
    }
    for (let k = 0; k < this.keepX.length; k++) {
      if (Math.abs(this.keepX[k] - sx) <= YIELD_KEEP_PX && Math.abs(this.keepY[k] - sy) <= YIELD_KEEP_PX) {
        return 0
      }
    }
    return share > YIELD_FAINT_SKIP && mass < YIELD_FAINT_MASS ? 2 : 1
  }

  drawDim(fb: Framebuffer, sx: number, sy: number, mass: number): void {
    fb.set(Math.floor(sx), Math.floor(sy), mass >= YIELD_BRIGHT_MASS ? YIELD_HOT : YIELD_COOL)
  }
}
