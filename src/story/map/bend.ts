import { mix, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Flight } from '../flight/flight'
import { half, type SkyView } from '../sky/view'
import { SKY } from '../play/play.constants'
import type { Nearer } from '../jump/nearer'
import { SMALL, WHOLE } from './map.constants'

interface Star {
  u: number
  v: number
}

/* The way out from the ship, one picture all along: her system closes to a point in the very sky behind it, then the universe draws in about that point. */
export class Bend {
  readonly view: SkyView
  /* How large the box stands once her system has closed to a point. */
  near: number = SKY.box
  /* The cell her star goes to. */
  readonly mid = { x: 0, y: 0 }

  /* `from` is what the middle of the flight's picture shows of the sky now, `star` where hers stands. */
  constructor(private readonly from: SkyView, private readonly star: Star, private readonly nearer: Nearer) {
    this.view = { ...from }
  }

  /* The cell it stands on now, for the view may be nearer to her. */
  get at(): { x: number; y: number } {
    const { mid, nearer: { by } } = this
    return { x: mid.x + by.x, y: mid.y + by.y }
  }

  /* Moves the flight's picture; the lens must stand as her camera has it. */
  flight({ lens, far, system }: Flight, closed: number): { x: number; y: number } {
    const f = smooth(0, 1, closed)
    const { at } = this
    lens.slide(Math.round((at.x - lens.x(0)) * f), Math.round((at.y - lens.y(0)) * f))
    far.place(lens, system.sunR)
    return { x: lens.x(0), y: lens.y(0) }
  }

  /* `sun`: the cell of the sun. The sky lets its own place of the star go over to that. */
  look(s: Screen, closed: number, wide: number, sun: { x: number; y: number }): void {
    const { from, star, view } = this
    const f = smooth(0, 0.8, closed)
    const x = mix(half(star.u - from.u) * from.box, sun.x - s.w / 2, f)
    const y = mix(half(star.v - from.v) * from.box, sun.y - s.h / 2, f)
    const close = from.box * Math.pow(this.near / from.box, f)
    view.box = close * Math.pow((s.w * WHOLE) / close, wide) * Math.pow(this.nearer.opens, f)
    view.u = star.u - x / view.box
    view.v = star.v - y / view.box
  }
}

/* How small the system stands on the way out, as the camera takes it. */
export const farOf = (closed: number): number => Math.pow(SMALL, Math.pow(smooth(0, 1, closed), 1.1))
