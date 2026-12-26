import type { Answerers } from '../force/answerers'
import type { Blow, Target } from '../force/force'
import { groundAt, seenAt, type Bench } from '../hands/bench'
import type { Cell } from '../land/here'
import { WAVE } from './glove.constants'

/* A push on its way, in the ground's picture: where its middle is, which way it goes, how far to what it was thrown at and how far it has come. */
export interface Wave {
  x: number
  y: number
  ux: number
  uy: number
  far: number
  gone: number
  share: number
  blow: Blow
  target: Target
  /* It goes along the ground, not up to something in the sky. */
  low: boolean
  struck: boolean
  dusty: number
  took: Set<Cell>
}

/* Where a target is seen in the ground's picture. */
export const sightOf = (bench: Pick<Bench, 'here'>, t: Target): { x: number; y: number } => t.seen?.() ?? { x: t.at.col, y: seenAt(bench.here, t.at) - 3 }

export function waveFrom(bench: Pick<Bench, 'here'>, from: { x: number; y: number }, target: Target, blow: Blow, share: number): Wave {
  const to = sightOf(bench, target)
  const far = Math.hypot(to.x - from.x, to.y - from.y)
  const k = far || 1
  return { ...from, ux: far === 0 ? blow.dir.x : (to.x - from.x) / k, uy: far === 0 ? blow.dir.y : (to.y - from.y) / k, far, gone: 0, share, blow, target, low: target.seen === undefined, struck: false, dusty: 0, took: new Set([target.at]) }
}

/* It goes after what moves in the sky. */
function homes(w: Wave): void {
  const at = w.struck ? undefined : w.target.seen?.()
  if (at === undefined) {
    return
  }
  const far = Math.hypot(at.x - w.x, at.y - w.y)
  w.far = w.gone + far
  if (far > 6) {
    w.ux = (at.x - w.x) / far
    w.uy = (at.y - w.y) / far
  }
}

/* One step on its way; false when nothing is left of it. */
export function flyWave(w: Wave, dt: number, bench: Bench, answerers: Answerers): boolean {
  const { puffs, here } = bench
  homes(w)
  const to = Math.min(dt * WAVE.pace, w.far + WAVE.past - w.gone)
  w.gone += to
  w.x += w.ux * to
  w.y += w.uy * to
  if (w.low) {
    const at = groundAt(here, w.x, w.y)
    /* Iron beside its way goes with it; whoever lives is passed by. */
    for (const k of answerers.around('push', at, WAVE.beside)) {
      if (k.harms !== true && !w.took.has(k.at)) {
        w.took.add(k.at)
        k.hit(w.blow, 1)
      }
    }
    for (w.dusty += to; w.dusty > WAVE.dust; w.dusty -= WAVE.dust) {
      for (const side of [-1, 1]) {
        const off = side * (WAVE.half + WAVE.more * w.share) * 0.8
        puffs.add({ x: at.col - w.uy * off, y: at.row + w.ux * off, z: 1, vx: w.ux * 60 - w.uy * side * 26, vy: (w.uy * 60 + w.ux * side * 26) * 0.7, vz: 9, life: 0.6, r: 1.6, grow: 5, c: puffs.dust, a: 0.42 })
      }
    }
  }
  if (!w.struck && w.gone >= w.far) {
    w.struck = true
    w.target.hit(w.blow, 1)
  }
  return w.gone < w.far + WAVE.past
}
