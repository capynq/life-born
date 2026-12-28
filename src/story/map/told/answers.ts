import { clamp, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { halfOf, paintRounds } from '../../rounds/paintRounds'
import { bodyOf, rimOf, roomBy } from '../../rounds/room'
import { ANSWERS } from '../../rounds/rounds.constants'
import type { Told } from '../../rounds/told'
import { READING, TOLD } from '../map.constants'
import type { Chart } from '../stars/chart'
import { readable } from '../stars/pointed'
import type { Light } from '../stars/reach'
import type { Spot } from '../stars/room'
import type { Body } from '../../hints/near/clear'
import { toldAt } from '../stars/noted'

export interface AsksPorts {
  readonly chart: Pick<Chart, 'of'>
  readonly calm: boolean
  year(): number
  read(id: number): void
}

/* The picture, and where a star stands on it. */
export interface Lies {
  readonly w: number
  readonly h: number
  at(light: Light): Spot
}

/* What the light held on a star says: what he knows of it, large over it, or that it is too far to see. */
export class Answers {
  /* Seconds it was held on this one. */
  private held = 0
  private at: Light | null = null
  private last: { light: Light; age: number; left: number } | null = null

  constructor(private readonly ports: AsksPorts) {}

  /* How far it has read, 0 to 1. */
  get share(): number {
    return clamp(this.held / READING.holdS)
  }

  private known(id: number): boolean {
    const { chart, year } = this.ports
    const note = chart.of(id)
    return note !== undefined && (note.cradle !== undefined || (note.sure === true && year() - note.year < READING.old))
  }

  /* `on`: the star it is held on. True in the step in which it proves too far. */
  step(dt: number, on: Light | null): boolean {
    this.held = on === null || on !== this.at ? 0 : this.held + dt
    this.at = on
    if (this.last !== null) {
      this.last.age += dt
      this.last.left = on === this.last.light ? 0 : this.last.left + dt
      this.last = this.last.left > ANSWERS.stays || (on !== null && on !== this.last.light) ? null : this.last
    }
    if (on === null || this.held < READING.holdS || this.held - dt >= READING.holdS) {
      return false
    }
    if (!readable(on)) {
      return true
    }
    if (!this.known(on.id) && this.ports.year() > 0) {
      this.ports.read(on.id)
    }
    this.last = { light: on, age: 0, left: 0 }
    return false
  }

  /* The star that has its answer over it. */
  get over(): Light | null {
    return this.last?.light ?? null
  }

  /* What it says, and the room that takes: over its star, or the nearest where it hides neither that nor the keys nor his wish. */
  private laid(map: Lies): { told: Told; body: Body } | null {
    const { last, ports: { chart } } = this
    const note = last === null ? undefined : chart.of(last.light.id)
    if (last === null || note === undefined) {
      return null
    }
    const { x, y } = map.at(last.light)
    const told = toldAt(note)
    const { w, h } = halfOf(told, 1)
    const own = { x: x - w, y: y - TOLD.over - 2 * h, w: 2 * w, h: 2 * h }
    const star = { x, y: y + TOLD.over, half: TOLD.over, high: 2 * TOLD.over }
    return { told, body: bodyOf(roomBy(map, own, [star, ...rimOf(map)]) ?? own) }
  }

  /* Nothing else is to stand here. */
  body(map: Lies): Body | null {
    return this.laid(map)?.body ?? null
  }

  paint(s: Screen, map: Lies, a: number, t: number): void {
    const { last, ports: { calm } } = this
    const laid = this.laid(map)
    if (last === null || laid === null) {
      return
    }
    const { told, body } = laid
    paintRounds(s, told, { x: body.x, y: body.y - body.high / 2, size: 1, a: a * smooth(ANSWERS.stays, ANSWERS.stays - 0.4, last.left), age: calm ? undefined : last.age, t: calm ? null : t })
  }
}
