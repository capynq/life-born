import { clamp } from '../../base/math'
import { AFAR } from '../../village/village.constants'
import { EdgeMark } from '../../village/edgeMark'
import { nearestShore, type Full } from '../footing'
import type { Ground } from '../ground/ground'
import type { Cell, Here } from '../here'
import { LANDFALL, SHIP } from '../land.constants'
import type { Near } from '../near/near'
import { placeOnGround } from '../spread'
import { footSpots } from '../view/ship/lander'
import type { Shuttle } from './shuttle'

/* Whether there is a shore she can set down on while she flies low, and where there is none, the mark that shows the way to the nearest. */
export class Landfall extends EdgeMark {
  /* Only open sea lies about her: nothing here can be landed on. */
  atSea = false
  private ground: Ground | null = null
  /* Seconds until she looks for a shore again: it takes too long for every frame, and more so for the one in which a ground comes. */
  private wait = 0

  constructor(here: Here, private readonly ship: Shuttle, private readonly full: Full) {
    super(here, 'isle')
  }

  /* Where she would set down when that place is pointed at. */
  shore(at: Cell): Cell | null {
    return this.atSea ? null : nearestShore(this.here, at, footSpots(this.ship.heading, SHIP.len), this.full)
  }

  /* `beside`: the mark of those who live out of sight; where they live is land too, and one mark is enough there. */
  step(dt: number, low: boolean, near: Near, sill: number, beside: EdgeMark): void {
    const { ground } = this.here
    if (!low || ground === null) {
      this.atSea = false
      this.ground = null
    } else {
      this.looks(dt, ground)
    }
    const shows = this.atSea && ground?.landfall !== undefined && beside.share === 0
    if (ground?.landfall !== undefined && (shows || this.share > 0)) {
      this.place(placeOnGround(ground.spot, ground.landfall), near, sill)
    }
    this.share = ground?.landfall === undefined ? 0 : clamp(this.share + (shows ? dt : -dt) / AFAR.comes)
  }

  private looks(dt: number, ground: Ground): void {
    this.wait = this.ground === ground ? this.wait - dt : LANDFALL.first
    this.ground = ground
    if (this.wait <= 0) {
      this.wait = LANDFALL.every
      this.atSea = nearestShore(this.here, this.ship, footSpots(this.ship.heading, SHIP.len), this.full) === null
    }
  }
}
