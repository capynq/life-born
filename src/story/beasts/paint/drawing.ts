import type { SunWay } from '../../land/ground/ground'
import type { Here } from '../../land/here'
import { shadeInk } from '../../land/near/figure/cast'
import { Puppet } from '../../land/near/figure/puppet'
import { EDGE, SHADE } from '../../village/folk/folk.constants'
import { BeastBody } from '../body/beastBody'
import { ROOM } from '../body/body.constants'
import type { Pose } from '../body/pose'
import type { Beast } from '../herd/beast'
import { DRAWN, STIRS, TURN } from './paint.constants'
import { Print } from './print'
import { Shade } from './shade'

const LINE = shadeInk(EDGE, DRAWN.line)
const SHADED = shadeInk(SHADE, DRAWN.much)
const body = new BeastBody()

/* One beast as it was last drawn, with its shadow. */
export class Drawing {
  readonly puppet = new Puppet()
  readonly shade = new Shade()
  /* Both of them in points, if they were drawn in cells for a finer picture. */
  readonly print = new Print()
  /* For how many points a cell it was drawn; 0: not yet, or too long ago. */
  fine = 0
  /* The middle of its head then: right of its feet, over them, and toward the viewer. */
  face: Readonly<BeastBody['face']> = { x: 0, u: 0, d: 0 }
  private inFine = 0
  private inUp = 0
  private age = 0
  private held: Pose | null = null

  /* How much it has moved since, and how long that is ago: 0 and up. Asked once a frame. */
  stirred({ pose }: Beast): number {
    const { held } = this
    this.age++
    if (held === null) {
      return Infinity
    }
    return Object.entries(STIRS).reduce((all, [part, much]) => all + Math.abs(Number(pose[part as keyof Pose]) - Number(held[part as keyof Pose])) * much, this.age * TURN.ages)
  }

  /* It was not looked at for a while: how it held itself then is not shown again. */
  forget(): void {
    this.fine = 0
    this.held = null
  }

  /* As it holds itself now. */
  draw(who: Beast, fine: number, here: Here, sun: SunWay, x: number, low: number): void {
    const { puppet, shade } = this
    this.fine = fine
    this.inFine = 0
    this.age = 0
    this.held = { ...who.pose }
    puppet.begin(fine, ROOM.wide, ROOM.high, ROOM.low, { x: sun.x * 0.75, u: 0.85, d: sun.y * 0.45 + 0.6 })
    body.draw(puppet, who.kind, who.pose)
    this.face = { ...body.face }
    puppet.finish(LINE)
    shade.cast(fine, body, who.kind, sun, SHADED)
    this.cut(who, here, x, low)
  }

  /* Rounded off for a picture of `fine` points a cell; the shadow lies `up` cells higher than its feet. */
  printed(fine: number, shaded: boolean, up: number): Print {
    const { puppet, shade, print } = this
    if (this.inFine !== fine || this.inUp !== up) {
      this.inFine = fine
      this.inUp = up
      print.of(fine, [...(shaded ? [{ sheet: shade, left: shade.left, top: shade.top - up }] : []), { sheet: puppet, left: puppet.left, top: puppet.top + 1 }])
    }
    return print
  }

  /* What is under water is not seen, nor what stands behind something: asked once a cell. */
  private cut({ sunk, row }: Beast, here: Here, x: number, low: number): void {
    const { fine, puppet: { box, left, top } } = this
    const stands = Math.round(row)
    const half = fine >> 1
    for (let v = Math.floor((box.j0 + top) / fine); v * fine < box.j1 + top; v++) {
      const drowned = sunk > 0.4 && v + 0.5 > -sunk
      for (let u = Math.floor((box.i0 + left + half) / fine); u * fine < box.i1 + left + half; u++) {
        if (drowned || here.hides(x + u, low + v, stands)) {
          this.clear(u * fine - half - left, v * fine - top, !drowned && here.leafy(x + u, low + v))
        }
      }
    }
  }

  /* Takes a cell away, its corner at a point of the sheet; of what is behind leaves every other point still shows. */
  private clear(i0: number, j0: number, leafy: boolean): void {
    const { fine, puppet: { cells, w, box } } = this
    for (let j = Math.max(box.j0, j0); j < Math.min(box.j1, j0 + fine); j++) {
      for (let i = Math.max(box.i0, i0); i < Math.min(box.i1, i0 + fine); i++) {
        if (!leafy || ((i + j) & 1) === 0) {
          cells[j * w + i] = 0
        }
      }
    }
  }
}
