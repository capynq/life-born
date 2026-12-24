import type { WorldMap } from '../worldMap'
import { unitOf, type WarMark } from '../worldWar'
import { WAY_LEAST_S } from './way.constants'

/* The key of two countries at war, in the order their mark names them. */
export const pairOf = (a: number, b: number): number => a * 256 + b

type Marched = Pick<WarMark, 'a' | 'b' | 'cell'>

interface March {
  from: number
  to: number
  start: number
}

/* The battle marks on their way: a war fought over another place now has its mark cross the ground between, instead of standing there at once. A war first seen has its mark where it is fought. */
export class BattleWay {
  private marches = new Map<number, March>()
  readonly shown = new Map<number, number>()
  moving = false

  settle(marks: readonly Marched[]): void {
    this.marches = new Map(marks.map((m) => [pairOf(m.a, m.b), { from: m.cell, to: m.cell, start: -Infinity }]))
    this.shown.clear()
    this.moving = false
  }

  feed(marks: readonly Marched[], land: WorldMap['land'], now: number): void {
    if (marks.length === 0 && this.marches.size === 0) {
      return
    }
    const next = new Map<number, March>()
    for (const m of marks) {
      const key = pairOf(m.a, m.b)
      const was = this.marches.get(key)
      if (was === undefined || was.to < 0 || m.cell < 0) {
        next.set(key, { from: m.cell, to: m.cell, start: -Infinity })
      } else {
        next.set(key, was.to === m.cell ? was : { from: placeOn(was, land, now), to: m.cell, start: now })
      }
    }
    this.marches = next
    this.moving ||= [...next.values()].some((march) => march.start === now)
  }

  step(land: WorldMap['land'], now: number): void {
    this.shown.clear()
    for (const [key, march] of this.marches) {
      this.shown.set(key, placeOn(march, land, now))
    }
    this.moving = [...this.marches.values()].some((march) => now < march.start + WAY_LEAST_S)
  }
}

/* The cell a mark has come to, straight over the globe from the one place to the other. */
function placeOn(march: March, { cols, rows }: Pick<WorldMap['land'], 'cols' | 'rows'>, now: number): number {
  const share = (now - march.start) / WAY_LEAST_S
  if (share >= 1) {
    return march.to
  }
  const from = unitOf(march.from, cols, rows, [0, 0, 0])
  const [x, y, z] = unitOf(march.to, cols, rows, [0, 0, 0]).map((v, i) => from[i] + (v - from[i]) * share)
  const size = Math.hypot(x, y, z)
  if (size < 1e-6) {
    return march.to
  }
  const lon = Math.atan2(y, x) / (Math.PI * 2)
  const col = Math.min(cols - 1, Math.floor((lon < 0 ? lon + 1 : lon) * cols))
  const row = Math.min(rows - 1, Math.floor((0.5 - Math.asin(z / size) / Math.PI) * rows))
  return row * cols + col
}
