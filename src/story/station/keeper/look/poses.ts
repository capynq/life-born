import { clamp, smooth } from '../../../base/math'
import type { Spot } from '../../plans/plan'
import type { Keeper } from '../keeper'
import type { Task } from '../round'
import { RAIL_OVER } from './house'
import { DARKNESS, PICKS } from '../ways/ways.constants'
import { HANGS } from './body.constants'
import { RESTS, type Pose } from './puppet'

const { cos, max, min, sin, PI } = Math

type Part = Partial<Pose>

/* Two knocks, and then it waits and listens. */
const KNOCKS = [0.9, 1.45] as const

/* What its hands and its head do at each chore, `s` seconds in and `f` of it done. The thing is eight cells before it. */
const DOES: Readonly<Record<Task['is'], (s: number, f: number, on: number) => Part>> = {
  pours: (_s, f, on) => ({ hands: [{ x: 8, y: -11 }, { x: 5 + 2 * on, y: -14 - 4 * on }], tilt: 0.35 * on, look: 0.5, leans: 0.15 * on + 0.05 * f }),
  straps: (s, _f, on) => ({ hands: [{ x: 9 + sin(s * 2.1) * 1.5, y: -8 }, { x: 7 - sin(s * 2.1) * 1.5, y: -9 }], leans: 0.6 * on, sunk: 0.35 * on, tilt: 0.3 * on, look: 0.9 }),
  wipes: (s, _f, on) => ({ hands: [null, { x: 8 + cos(s * 2.6) * 3, y: -20 + sin(s * 2.6) * 3 }], tilt: -0.12 * on, leans: 0.1 }),
  winds: (s, _f, on) => ({ hands: [{ x: 5, y: -17 }, { x: 9 + cos(s * 4) * 1.2, y: -20 + sin(s * 4) * 1.2 }], tilt: 0.3 * on, leans: 0.1 }),
  rights: (_s, f, on) => ({ hands: f < 0.7 ? [{ x: 8, y: -9 }, { x: 6, y: -8 }] : [null, null], leans: 0.45 * on * (f < 0.7 ? 1 : 0), sunk: 0.2 * on * (f < 0.7 ? 1 : 0), tilt: f < 0.7 ? 0.2 : 0.45 * on }),
  /* Its head far back, a hand on its lamp. */
  shines: (s, _f, on) => ({ hands: [null, { x: 6 * on + 3 * (1 - on), y: -14 - 10 * on + sin(s * 0.9) }], leans: -0.25 * on, tilt: -0.3 * on }),
  knocks: (s, _f, on) => {
    const hit = KNOCKS.some((k) => s > k - 0.12 && s < k + 0.06)
    const waits = s > 2
    return { hands: [null, waits ? null : { x: (hit ? 10 : 7) * on + 3 * (1 - on), y: -15 }], tilt: waits ? 0.5 * on : 0.1, leans: waits ? 0.2 : 0, look: waits ? 0.5 : 0.1 }
  },
}

/* Hand over hand on the rail that runs over it. */
function onRail(gait: number, high: number): [Spot, Spot] {
  const at = (f: number): Spot => {
    const t = (((gait + f) % 1) + 1) % 1
    const back = t < 0.7
    const x = back ? 11 - (t / 0.7) * 9 : 2 + ((t - 0.7) / 0.3) * 9
    return { x, y: -high + (back ? 0 : sin(((t - 0.7) / 0.3) * PI) * 2) }
  }
  return [at(0.5), at(0)]
}

/* Down to the deck with one hand, and up again with what lay there, to look at it. */
function picks(s: number): Part {
  const low = smooth(0, PICKS.bends, s) * (1 - smooth(PICKS.takes, PICKS.takes + 0.9, s))
  const up = smooth(PICKS.takes, PICKS.takes + 1, s)
  return s <= 0 ? { tilt: 0.25 } : { sunk: 0.7 * low, leans: 0.8 * low, tilt: 0.3 * low + 0.42 * up, look: 0.8 * low - 0.1 * up, hands: [{ x: 10 + 3 * up, y: -2 - 20 * up }, null] }
}

/* A palm on the wall before it, a little higher and a little lower, and at the lever that is pushed up. */
function gropes(s: number, pulls: number): Part {
  const on = smooth(DARKNESS.stops - 0.5, DARKNESS.stops, s)
  const up = smooth(0.4, DARKNESS.pulls - 0.2, pulls)
  const feels = pulls > 0 ? 0 : sin(s * 2.4) * 3
  return { tilt: 0.35 * (1 - on), look: 0.3, leans: 0.25 * on, hands: on <= 0 ? [null, null] : [{ x: 6 + 6 * on, y: -8 - 7 * on - feels - 5 * up }, null] }
}

const sinks = (f: number): Part => ({ sunk: f, leans: 0.7 * f, tilt: 0.7 * f, look: 1.1 * f, strides: 0 })
const sprawls = (f: number): Part => ({ strides: 0, tilt: 0.25 * f, hands: [{ x: 7 + 6 * f, y: -4 - 22 * f }, { x: 3 + 8 * f, y: -3 - 17 * f }] })

/* Both hands under its lantern, up and out to him. */
const lifted = (f: number): Part => ({ lifts: f, leans: 0.25 * f, tilt: 0.1 * f, hands: [{ x: HANGS[0].x + 5 * f, y: HANGS[0].y - 18 * f }, { x: HANGS[1].x + 5 * f, y: HANGS[1].y - 19.5 * f }] })

/* How it stands just now, out of what it is about. `hangs`: how far it has gone over to its rail, 0 to 1. */
export function poseOf({ mind, grip, t }: Keeper, { hangs, strides, lame }: { hangs: number; strides: number; lame: boolean }): Pose {
  const { round, does, left, way, gait, forS } = mind
  const look = left ? PI - way : way
  const own: Part = {}
  if (does === 'round' && round.doesS !== null) {
    const s = round.doesS
    const all = round.now.s
    Object.assign(own, DOES[round.now.is](s, s / all, smooth(0, 0.6, s) * (1 - smooth(all - 0.6, all, s))))
  } else if (does === 'listens') {
    /* Its palm flat on the wall, its head aside. */
    const on = smooth(0, 0.3, forS)
    Object.assign(own, { hands: [{ x: 3 + 9 * on, y: -8 - 14 * on }, null], tilt: 0.5 * on })
  } else if (does === 'looks') {
    Object.assign(own, { tilt: 0.22 * sin(t * 1.3), leans: 0.2 })
  } else if (does === 'after') {
    Object.assign(own, { leans: 0.4, hands: [{ x: 12, y: -16 + sin(gait * 6) }, { x: 10, y: -12 - sin(gait * 6) }] })
  } else if (does === 'bears') {
    const on = smooth(0, 0.5, grip.forS ?? 1)
    Object.assign(own, { hands: [null, { x: 4 + 8 * on, y: -8 - 11 * on }], leans: -0.1, tilt: 0.2 })
  } else if (does === 'picks') {
    Object.assign(own, picks(mind.atS))
  } else if (does === 'gropes') {
    Object.assign(own, gropes(forS, mind.atS))
  } else if (does === 'greets') {
    Object.assign(own, lifted(mind.lifts))
  } else if (does === 'down') {
    Object.assign(own, mind.fell === 'shock' ? sinks(mind.down) : sprawls(mind.down))
  }
  const pose: Pose = { ...RESTS, gait, strides, look, lame, hangs, ...own }
  if (hangs > 0.5 && pose.hands[0] === null && pose.hands[1] === null) {
    pose.hands = onRail(gait, RAIL_OVER - 1)
  }
  return pose
}

/* How large its steps are by how fast it goes. */
export const stridesOf = (vx: number): number => clamp(max(0, min(1, Math.abs(vx) / 9)))
