import { CloseHole } from './closeHole'
import { holeLadder, rungIndexFor } from './closeHoleLadder'
import { discTone } from './closeHoleShade'
import type { Framebuffer } from './framebuffer'
import { DETAIL_CAP, detailRanks, tierOf, type DetailCandidate } from './lod'
import type { CloseScene } from './closeScene'
import { HOLE_SHADOW_MAX_PX } from './holeSize'

const HOLE_REACH = 12

interface MapHole extends DetailCandidate {
  x: number
  y: number
  lambda: number
  jet: number
  axis: number
}

/* The holes of one map frame, drawn by the same renderer as the close-up and the card portrait. A hole is drawn at its true radius (holeSize): shadow and photon ring tinted by its feeding. The ones that are feeding or jetting and big enough for the lens look compete for the detail cap (with the close-up's own actors); those the cap turns away keep the small look, the same core without the disc and jets. */
export class MapHoles {
  readonly rig = new CloseHole()
  private readonly list: MapHole[] = []
  private count = 0
  private readonly eligible: MapHole[] = []

  /* The live page builds the lens tables ahead, a slice per frame, instead of when first drawn. */
  defer(): void {
    holeLadder.deferred = true
  }

  begin(): void {
    this.count = 0
  }

  add(fb: Framebuffer, x: number, y: number, r: number, lambda: number, jet: boolean, axis: number): void {
    const reach = r * HOLE_REACH + 2
    if (x < -reach || y < -reach || x > fb.width + reach || y > fb.height + reach) {
      return
    }
    let h = this.list[this.count]
    if (h === undefined) {
      h = { x: 0, y: 0, r: 0, dist: 0, subject: false, lambda: 0, jet: 0, axis: 0 }
      this.list.push(h)
    }
    h.x = x
    h.y = y
    h.r = r
    h.lambda = lambda
    h.jet = jet ? 1 : 0
    h.axis = axis
    this.count++
  }

  /* How much of the detail cap the close-up scene leaves: its subject (a body itself) and every actor at the detail tier use it. */
  static capLeft(close: CloseScene | undefined): number {
    if (close === undefined) {
      return DETAIL_CAP
    }
    let used = close.self === undefined ? 0 : 1
    for (const a of close.actors) {
      if (a.tier === 'detail') {
        used++
      }
    }
    return Math.max(0, DETAIL_CAP - used)
  }

  flush(fb: Framebuffer, time: number, cap: number): void {
    if (this.count === 0) {
      return
    }
    holeLadder.want(rungIndexFor(HOLE_SHADOW_MAX_PX))
    const cx = fb.width / 2
    const cy = fb.height / 2
    const eligible = this.eligible
    eligible.length = 0
    for (let k = 0; k < this.count; k++) {
      const h = this.list[k]
      h.dist = Math.hypot(h.x - cx, h.y - cy)
      if (tierOf('hole', h.r) === 'detail' && (h.jet > 0 || discTone(h.lambda).on)) {
        eligible.push(h)
      }
    }
    const chosen = detailRanks(eligible, Math.min(fb.width, fb.height), cap)
    for (let k = 0; k < this.count; k++) {
      const h = this.list[k]
      this.rig.draw(fb, null, { cx: h.x, cy: h.y, shadowPx: h.r, lambda: h.lambda, time, axis: h.axis, jet: h.jet, lens: chosen.has(h) })
    }
  }

  pump(): void {
    if (holeLadder.pending) {
      holeLadder.pump()
    }
  }
}
