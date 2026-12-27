import type { View } from '../../view/groundView'
import type { Swept } from '../../view/keptGround'
import type { Near } from '../near'
import { COARSER, NEAR } from '../near.constants'
import type { NearScreen } from '../nearScreen'
import { FineSheet, type Grounds, type Part } from './fineSheet'
import { tiles } from './tiles'

/* The middle of what is laid stays that of the view as this grows and shrinks. */
const about = (v: View, { w, h }: { w: number; h: number }): Part => ({ left: Math.floor(v.cx - w / 2), top: Math.floor(v.cy - h / 2), w, h })

/* It is enough for the view as near as it is. */
const fits = ({ w, h }: FineSheet, near: Near): boolean => w >= near.w && h >= near.h

/* The ground from near. One sheet of it is seen; while the view comes nearer or goes the next one, finer or coarser, is made a little each frame and takes its place when it is whole. */
export class FineGround {
  private seen = new FineSheet()
  private next = new FineSheet()
  /* The last picture was painted from the sheet. */
  private live = false

  /* Makes ready what will be seen in a moment, and with it what every ground needs. */
  ahead(on: Grounds | null, v: View, near: Near, until: number): void {
    const { seen, next, live } = this
    const fine = this.wanted(near)
    if ((fine > 1 && !tiles.has(fine)) || on === null || fine === 1 || (live && seen.fine === fine)) {
      next.clear()
      tiles.make(fine, until)
      return
    }
    next.bring(on, fine, about(v, near.room(fine)), until)
  }

  /* The next sheet to make. One that is begun is finished first if it comes closer to what is wanted: else a slow page, always starting anew, would never get there. */
  private wanted(near: Near): number {
    const { seen, next, live } = this
    if (near.fine === 1) {
      return near.soon
    }
    if (live && near.mayGo && seen.fine >= near.fine && (seen.fine === near.fine || !near.rests)) {
      return seen.fine === NEAR.first ? 1 : Math.max(NEAR.first, seen.fine - COARSER)
    }
    const closer = Math.abs(next.fine - near.fine) < Math.abs(seen.fine - near.fine)
    if (live && next.begun && closer && fits(next, near)) {
      return next.fine
    }
    return live && seen.fine === near.fine ? near.soon : near.fine
  }

  /* How many points a cell has in this picture: as many as it should, unless those are still being made. `may`: it may be fine at all. */
  fineOf(near: Near, may: boolean): number {
    const { fine } = near
    const { seen, next, live } = this
    if (!may || fine === 1) {
      this.live = false
      return 1
    }
    const off = (s: FineSheet): number => Math.abs(s.fine - fine)
    if (live && seen.fine === fine) {
      return fine
    }
    if (next.whole && fits(next, near) && (!live || !fits(seen, near) || off(next) < off(seen))) {
      this.seen = next
      this.next = seen
      seen.clear()
      this.live = true
      return next.fine
    }
    if (live && fits(seen, near)) {
      return seen.fine
    }
    return live ? fine : 1
  }

  lay(p: NearScreen, on: Grounds, v: View, near: Near, swept: readonly Swept[]): void {
    const { seen } = this
    const room = near.room(p.fine)
    seen.bring(on, p.fine, about(v, { w: Math.max(room.w, p.w), h: Math.max(room.h, p.h) }))
    for (const { first, many, r0, r1 } of swept) {
      const end = first + many
      seen.sweep(on, first - 1, Math.min(end, r1))
      if (end > r1) {
        seen.sweep(on, r0 - 1, r0 + end - r1)
      }
    }
    seen.dim(on)
    seen.copy(p, Math.floor(v.cx - v.sx), Math.floor(v.cy - v.sy))
  }
}
