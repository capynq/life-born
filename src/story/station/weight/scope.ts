import { clamp } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Spot } from '../plans/plan'
import type { Solid } from '../walk/solid'
import type { Led } from './led'
import { SCOPE } from './led.constants'

interface Small { w: number; left: number; top: number; per: number; cells: Uint8Array }

/* By the places the drone looked out as it took him: what stands there is another the next time. */
const MADE = new WeakMap<readonly Spot[], Small>()

/* The whole place no larger than a hand: 0 nothing, 1 hull, 2 its outline. */
function smallOf(on: Solid, places: readonly Spot[]): Small {
  const made = MADE.get(places)
  if (made !== undefined) {
    return made
  }
  const { box } = on.plan
  const per = Math.max(SCOPE.per, Math.ceil(box.w / SCOPE.wide))
  const [w, h] = [Math.ceil(box.w / per), Math.ceil(box.h / per)]
  const there = (i: number, j: number): boolean => {
    const [x, y] = [box.left + (i + 0.5) * per, box.top + (j + 0.5) * per]
    return on.hard(x, y) || on.within(x, y)
  }
  const cells = new Uint8Array(w * h)
  for (let o = 0; o < cells.length; o++) {
    const [i, j] = [o % w, Math.floor(o / w)]
    const rim = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !there(i + dx, j + dy))
    cells[o] = there(i, j) ? 1 + Number(rim) : 0
  }
  const small = { w, left: box.left, top: box.top, per, cells }
  MADE.set(places, small)
  return small
}

/* From far off he sees nothing of where he goes: the drone holds up a small picture of it, every place on it a grain, and the one it takes him to alight. */
export function paintScope(s: Screen, on: Solid, { goal, places, forS }: Led, at: Spot, t: number): void {
  const a = clamp((forS - SCOPE.afterS) / SCOPE.inS)
  if (goal === null || a <= 0) {
    return
  }
  const { w, left, top, per, cells } = smallOf(on, places)
  const [L, T] = [Math.round(at.x - w / 2), Math.round(at.y + SCOPE.under)]
  const { c, lit } = SCOPE
  for (let o = 0; o < cells.length; o++) {
    if (cells[o] > 0) {
      s.ink(L + (o % w), T + Math.floor(o / w), c, a * (cells[o] === 2 ? SCOPE.rim : SCOPE.fill))
    }
  }
  const spot = (k: Spot): [number, number] => [L + Math.floor((k.x - left) / per), T + Math.floor((k.y - top) / per) - 1]
  for (const k of places) {
    s.ink(...spot(k), lit, a * SCOPE.others)
  }
  const [x, y] = spot(goal)
  const burns = a * (0.8 + 0.2 * Math.sin(t * SCOPE.rate))
  for (const [dx, dy] of [[0, 0], [0, -1], [0, -2], [-1, -3], [1, -3], [0, -3], [0, -4]]) {
    s.ink(x + dx, y + dy, lit, burns)
  }
  s.glow(x, y - 2, SCOPE.glow, lit, 0.5 * a, 4)
}
