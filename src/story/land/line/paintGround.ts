import { clamp, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { between } from '../../base/tint'
import { INK, SEEN } from '../../line/line.constants'
import { arcs, hook, paintReel } from '../../station/line/paintLine'
import type { Here, Standing } from '../here'
import { taken } from '../near/figure/fineHero'
import type { Hold } from '../near/figure/pose'
import { NearScreen } from '../near/nearScreen'
import type { GroundLine } from './groundLine'
import { paintDrift } from './heavy/paintDrift'

const RING = { turns: 0.6, a: 0.95, winding: 0.35, flat: 0.8 } as const
const TAUT = 420
const HIP = 8

/* The trunks and boulders among all that stands. */
export const drifting = (p: Screen, { drifts }: GroundLine, here: Here): Standing[] => drifts.all.map((k) => ({ row: k.row, paint: () => paintDrift(p, k, here) }))

/* The ring on what the hook would take, the rope with its hook, and the sparks. */
export function paintGroundLine(p: Screen, line: GroundLine, here: Here, t: number): void {
  if (!line.worn) {
    return
  }
  line.frame.w = p.w
  line.frame.h = p.h
  const { ringed, shot, bits } = line
  if (ringed !== null) {
    const [x, y] = [Math.round(here.x(ringed.col)), Math.round(here.y(ringed.row, ringed.col) - ringed.up)]
    const a = shot.ready ? RING.a : RING.winding
    arcs(p, x, y + 1, ringed.r, t * RING.turns, INK.dark, a * 0.75)
    arcs(p, x, y, ringed.r, t * RING.turns, INK.own, a)
    if (ringed.is === 'fast') {
      p.ink(x, y, INK.own, a)
    }
  }
  if (shot.out) {
    rope(p, line, here)
    hook(p, here.x(shot.tip.x), here.flat(shot.tip.y), shot.way)
  }
  for (const { x, y, c, left, lasts } of bits.all) {
    p.add(Math.floor(here.x(x)), Math.floor(here.flat(y)), c[0], c[1], c[2], clamp((left / lasts) * 1.6))
  }
}

function rope(p: Screen, { rope: { x, y }, strain }: GroundLine, here: Here): void {
  const c: RGB = between(INK.rope, INK.taut, clamp(strain / TAUT))
  for (const [by, ink, a] of [[1, INK.shade, 0.85], [0, c, 1]] as const) {
    for (let k = 0; k + 1 < SEEN.points; k++) {
      p.stroke(here.x(x[k]), here.flat(y[k]) + by, here.x(x[k + 1]), here.flat(y[k + 1]) + by, ink, a)
    }
  }
}

/* The reel at his hip; from near it is drawn as a part of him. */
export function paintHip(p: Screen, { worn, shot, hands: { bench: { pilot, here } } }: GroundLine): void {
  if (worn && pilot.face !== 'back') {
    const small = p instanceof NearScreen && p.fine > 1 ? 1 - taken(p.close) : 1
    paintReel(p, here.x(pilot.col), here.y(pilot.row, pilot.col) - pilot.climb - HIP, { turn: 0, left: pilot.left }, shot, small)
  }
}

/* The hand that has the rope. */
export function holdOf({ shot, hands: { bench: { pilot, here } } }: GroundLine): Hold | null {
  if (!shot.out || shot.is === 'winds') {
    return null
  }
  const x = here.x(shot.tip.x) - here.x(pilot.col)
  const up = here.y(pilot.row, pilot.col) - pilot.climb - here.flat(shot.tip.y)
  const d = Math.hypot(x, up - 11) || 1
  return { x: (x / d) * 9, up: 11 + ((up - 11) / d) * 9, flame: false, palm: false }
}
