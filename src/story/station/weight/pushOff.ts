import type { Body } from '../walk/body'
import type { Spring } from '../walk/leap'
import type { Solid } from '../walk/solid'
import { BODY, HANDS, LEAP } from '../walk/walk.constants'
import { mix } from '../../base/math'
import { AFLOAT } from './weight.constants'

interface Wants { side: number; up: number }

const { half, high, middle } = BODY

/* Which way what he floats by pushes him: away from it; null where nothing is near enough. */
function awayFrom(on: Solid, { x, y }: Body): { x: number; y: number } | null {
  const meets = (dx: number, dy: number): boolean => [-1, 0, 1].some((k) => on.hard(x + dx + (dx === 0 ? k * half : 0), y + dy + (dy === -middle ? k * (middle - 2) : 0)))
  const { near } = AFLOAT
  const away = {
    x: Number(meets(-half - near, -middle)) - Number(meets(half + near, -middle)),
    y: Number(meets(0, -high - near)) - Number(meets(0, near - 1)),
  }
  return away.x === 0 && away.y === 0 ? null : away
}

/* Afloat by something hard he pushes himself off from it again, and the keys turn that aside. */
export function byHull(on: Solid, b: Body, { side, up }: Wants): Spring | null {
  const away = awayFrom(on, b)
  if (away === null) {
    return null
  }
  const [x, y] = [away.x + side * AFLOAT.keys, away.y - up * AFLOAT.keys]
  const v = mix(LEAP.least, LEAP.most, LEAP.tap) / (Math.hypot(x, y) || 1)
  return { vx: x * v, vy: y * v }
}

/* Off from what his hands hold: up and away, and where he weighs nothing just the way he wants. */
export function offHand(on: Solid, { mode, side, x, y }: Body, a: Wants): Spring {
  const way = mode === 'hold' ? -side : a.side
  if (on.weightAt(x, y - middle) !== 'none') {
    return { vx: way * HANDS.off, vy: -HANDS.off }
  }
  const rise = way === 0 && a.up === 0 ? 1 : a.up
  return { vx: way * AFLOAT.off, vy: -rise * HANDS.off }
}
