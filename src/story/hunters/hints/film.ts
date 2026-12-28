import { clamp, mix } from '../../base/math'
import { drawn } from '../../beasts/hints/drawn'
import { poseOf } from '../../beasts/body/pose'
import { ground } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import type { Film } from '../../hints/film/films'
import type { Stage } from '../../hints/film/stage'
import { kinOf } from '../kin'
import { LUNGE, PATHS } from './hints.constants'

const KIN = kinOf(LUNGE.world, true)

/* One of them, its feet at x, y; `shines`: how bright its eyes are. */
export function hunter(k: Stage, x: number, y: number, pose: Parameters<typeof poseOf>[0], shines: number): void {
  if (KIN === null) {
    return
  }
  const face = drawn(k, KIN.kind, poseOf(pose), x, y, 1.5)
  if (shines > 0) {
    const aside = Math.abs(Math.cos(pose?.yaw ?? 0)) > 0.4
    const [ahead, y0] = [Math.round(face.x + Math.cos(pose?.yaw ?? 0) * 2), Math.round(face.y) - 1]
    k.s.glow(ahead, y0 + 1, LUNGE.eyes * shines, KIN.eyes, 0.85, 5)
    for (const side of aside ? [0] : [-3, 2]) {
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        k.s.ink(ahead + side + i, y0 + j, i === j ? LUNGE.shine : KIN.eyes)
      }
    }
  }
}

/* It crouches behind his back, he goes a step across its way, and it flies past where he stood. */
export const LUNGES: Film = { lasts: 3.2, down: [0.34, 0.54], still: [0.24, 0.66], only: (_, toward) => toward, play: (k) => {
  const { toward, s, f } = k
  const level = toward === 'w' || toward === 's'
  const { from, past, on, him, goes } = PATHS[toward]
  const air = clamp((f - 0.5) / 0.2)
  const flies = air > 0 && air < 1
  const winds = f < 0.5 ? k.at(0.1, 0.4) : 0
  const at = mix(from, past, air)
  const high = Math.sin(air * Math.PI) * LUNGE.high
  const pose = { yaw: (level ? 0.12 : Math.PI / 2) + Math.sin(f * 90) * 0.12 * winds, crouch: flies ? 0 : 0.5 + 0.5 * winds, run: flies ? 1 : 0, going: flies ? 1 : 0, phase: 0.1 }
  const steps = k.at(0.36, 0.52) * goes
  const [x, y] = level ? [at, on] : [on, at]
  const his = level ? { x: him.x, y: him.y + steps } : { x: him.x + steps, y: him.y }
  ground(k)
  s.veil(0, 0, s.w, s.h, LUNGE.night, () => LUNGE.much)
  const both = [
    { row: y, draws: () => hunter(k, x, y - high, pose, 0.7 + winds * 0.6) },
    { row: his.y, draws: () => hero(k, his.x, his.y, { face: level ? 'side' : 'front', gait: k.down ? f * 14 : 0 }) },
  ]
  both.sort((a, b) => a.row - b.row).forEach(({ draws }) => draws())
} }
