import { CloseHole, SKY_BAND, type HoleLook } from './closeHole'
import { holeLadder, rungIndexFor } from './closeHoleLadder'
import { ORBITS } from './closeHoleOrbit'
import { discTone } from './closeHoleShade'
import type { Framebuffer } from './framebuffer'
import { DETAIL_CAP, detailRanks, tierOf, type DetailCandidate } from './lod'
import type { CloseScene } from './closeScene'
import { HOLE_SHADOW_MAX_PX } from './holeSize'
import type { HoleShown } from './remnantBook'
import { holeReach } from './remnantLook'
import { pumpRemnantTables } from './remnantTables'
import { motionTime } from './stars'

interface MapHole extends DetailCandidate {
  x: number
  y: number
  shown: Readonly<HoleShown>
}

/* The holes of one map frame, drawn by the same renderer as the close-up and the card portrait. A hole is drawn at its true radius (holeSize): shadow and photon ring, and what its feeding and its last events give it (remnantBook). The ones that are feeding, jetting or tearing a star and big enough for the lens look compete for the detail cap (with the close-up's own actors); those the cap turns away keep the small look, the same core without the disc and jets. A quiet one costs next to nothing and is always whole. */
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

  add(fb: Framebuffer, x: number, y: number, r: number, shown: Readonly<HoleShown>): void {
    const reach = r * holeReach(shown.jet, shown.torn) + 2
    if (x < -reach || y < -reach || x > fb.width + reach || y > fb.height + reach) {
      return
    }
    let h = this.list[this.count]
    if (h === undefined) {
      h = { x, y, r, dist: 0, subject: false, shown }
      this.list.push(h)
    }
    h.x = x
    h.y = y
    h.r = r
    h.shown = shown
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

  flush(fb: Framebuffer, realTime: number, cap: number, lift = 0): void {
    if (this.count === 0) {
      return
    }
    holeLadder.want(rungIndexFor(HOLE_SHADOW_MAX_PX))
    const cx = fb.width / 2
    const cy = fb.height / 2 - lift
    const eligible = this.eligible
    eligible.length = 0
    for (let k = 0; k < this.count; k++) {
      const h = this.list[k]
      h.dist = Math.hypot(h.x - cx, h.y - cy)
      if (tierOf('hole', h.r) === 'detail' && (h.shown.jet > 0 || h.shown.torn > 0 || discTone(h.shown.lambda).on)) {
        eligible.push(h)
      }
    }
    const chosen = detailRanks(eligible, Math.min(fb.width, fb.height), cap)
    const time = motionTime(realTime)
    for (let k = 0; k < this.count; k++) {
      const h = this.list[k]
      const look: HoleLook = { cx: h.x, cy: h.y, shadowPx: h.r, time, ...h.shown, wind: 0, lens: chosen.has(h) }
      if (h.r > SKY_BAND[0]) {
        this.rig.sky(fb, look)
      }
      this.rig.draw(fb, null, look)
    }
  }

  pump(): void {
    if (holeLadder.pending && ORBITS.ready) {
      holeLadder.pump()
    } else {
      pumpRemnantTables()
    }
  }
}
