import { clamp, smooth, TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { ANSWER } from '../../dash/answer/answer.constants'
import { WARM } from '../film/film.constants'
import { FIRST_LOOK, INK } from '../hints.constants'
import { glanceAt } from '../../land/aboard/steer/glance'
import type { Cell } from '../../land/here'
import type { LandScene } from '../../land/landScene'
import type { Part } from '../../flight/needs'
import type { Lore } from '../../lore/lore'
import { apart } from '../../village/lay/lie'
import type { Irons } from './irons'

const { each, iron, fades, ring: wide, stays, line, closes } = FIRST_LOOK

/* A thick ring in four arcs with a dark edge, that closes in on its thing as it comes. */
function round(s: Screen, x: number, y: number, r: number, much: number, turn: number): void {
  const far = r * (1 + (1 - much) * closes)
  const n = Math.ceil(far * TAU * 1.5)
  const arc = (from: number, wide: number, c: RGB, a: number): void => {
    for (let k = 0; k < n; k++) {
      if ((k * 4) % n < n * line.dash) {
        const b = (k / n) * TAU + turn
        for (let d = from; d < from + wide; d += 0.7) {
          s.ink(Math.round(x + Math.cos(b) * (far + d)), Math.round(y + Math.sin(b) * (far + d) * line.flat), c, a * much)
        }
      }
    }
  }
  s.glow(x, y, far * 2, WARM, 0.35 * much, 5)
  arc(-1, line.wide + 2, INK.dark, 0.55)
  arc(0, line.wide, WARM, 1)
}

/* His first steps on a ground, once on each: what is broken of her is ringed, one part after the other, then the view goes to the nearest iron and back to him. His keys are his own all the while, and a step he takes ends the look; the ring stays on the iron until he has some, and comes back each time he steps out. */
export class FirstLook {
  /* Seconds since he stepped out; null: not yet, or it is over. */
  private s: number | null = null
  private t = 0
  private thing: Cell | null = null
  /* Where he came out, until he goes from there. */
  private from: Cell | null = null
  /* The grounds he has looked at. */
  private readonly known = new Set<string>()
  private again = false
  /* Her parts that were broken then, and the seconds until all were ringed. */
  private hurt: readonly Part[] = []

  private get parts(): number {
    return this.hurt.length * each
  }

  constructor(private readonly land: LandScene, private readonly lore: Pick<Lore, 'times'>, private readonly irons: Pick<Irons, 'next'>, private readonly calm: boolean) {}

  /* The view is not his alone just now. */
  get on(): boolean {
    return this.s !== null && this.from !== null && this.s < this.parts + iron
  }

  step(dt: number): void {
    const { land, lore, land: { afoot: { pilot }, ship, here, near, works: { bench: { yard }, hands: { spots } } } } = this
    if (land.phase !== 'foot' || lore.times('take') > 0) {
      this.s = land.look = null
      return
    }
    if (this.s === null && pilot.climb > 0) {
      return
    }
    if (this.s === null) {
      /* With his last air the water goes first, and this waits. */
      if (land.ports.needs.air < ANSWER.bare) {
        return
      }
      const ground = JSON.stringify(yard.key)
      this.again = this.known.has(ground)
      this.known.add(ground)
      this.hurt = this.again ? [] : [...spots.wanting]
      this.s = 0
      this.from = this.again ? null : { col: pilot.col, row: pilot.row }
    }
    this.s += dt
    this.t += this.calm ? 0 : dt
    if (this.from !== null && apart(this.from, pilot) > FIRST_LOOK.steps) {
      this.from = null
    }
    this.thing = this.irons.next
    const goes = this.on && this.s > this.parts && !this.calm && !land.danger.alarm
    land.look = goes && this.thing !== null ? glanceAt(here, ship, this.thing, near) : null
  }

  paint(s: Screen): void {
    const { s: since, thing, land: { works: { hands: { spots } }, here, near }, hurt, parts } = this
    if (since === null) {
      return
    }
    const turn = this.t * line.turns
    hurt.forEach((part, n) => {
      const much = smooth(n * each, n * each + fades, since) * (1 - smooth((n + 1) * each - fades / 2, (n + 1) * each + fades / 2, since))
      if (much > 0.03) {
        const { x, y } = spots.at(part)
        round(s, near.across(here.x(x)), near.down(here.flat(y)), wide.part * near.z, much, turn)
      }
    })
    const there = clamp(smooth(parts, parts + fades, since) * (1 - smooth(stays - 1, stays, since)))
    if (thing !== null && there > 0.03) {
      round(s, near.across(here.x(thing.col)), near.down(here.y(thing.row, thing.col) - FIRST_LOOK.lies), wide.iron * near.z, there, turn)
    }
  }
}
