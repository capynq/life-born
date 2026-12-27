import { moved, rootedBy } from '../../land/edge/moved'
import { shiftOf } from '../../land/edge/spots'
import { FRAME } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { BANK } from '../river.constants'
import type { Course, KeptRiver } from './course'

interface Box {
  left: number
  right: number
  top: number
  end: number
}

const boxes = new WeakMap<Course, Box>()

/* How far a river goes over its ground, with what is green beside it. */
function boxOf(course: Course): Box {
  const known = boxes.get(course)
  if (known !== undefined) {
    return known
  }
  const places = [...course.legs.flatMap((leg) => leg.flatMap((v, k) => (k % 2 === 0 ? [{ col: v, row: leg[k + 1] }] : []))), ...course.pools]
  const [cols, rows] = [places.map((k) => k.col), places.map((k) => k.row)]
  const box = { left: Math.min(...cols) - BANK.green, right: Math.max(...cols) + BANK.green, top: Math.min(...rows) - BANK.green, end: Math.max(...rows) + BANK.green }
  boxes.set(course, box)
  return box
}

/* Whether a river is seen on the ground about a spot, whichever ground of its world it was made on. */
export function isSeen({ course, spot }: Pick<KeptRiver, 'course' | 'spot'>, from: number): boolean {
  if (spot === from) {
    return true
  }
  const { col, row } = shiftOf(spot, from)
  const { left, right, top, end } = boxOf(course)
  return right > col && left < col + FRAME.w && end > row && top < row + FRAME.h
}

/* The way of a river as it goes over a ground that lies `by` from its own. The lake that it came out of lies on its own ground alone. */
function courseBy({ legs, pools, stone, ...rest }: Course, by: Cell): Course {
  return {
    ...rest, lake: false,
    legs: legs.map((leg) => leg.map((v, k) => v - (k % 2 === 0 ? by.col : by.row))),
    pools: pools.filter((k) => k.mouth === undefined).map((k) => moved(k, by)),
    ...(stone === undefined ? {} : { stone: moved(stone, by) }),
  }
}

/* The rivers that go over the ground about a spot, as they lie there. */
export function seenFrom<T extends KeptRiver>(rivers: readonly T[], spot: number): T[] {
  return rivers.filter((k) => isSeen(k, spot)).map((k) => {
    if (k.spot === spot) {
      return k
    }
    const by = shiftOf(k.spot, spot)
    return { ...k, course: courseBy(k.course, by), ...(k.homes === undefined ? {} : { homes: k.homes.map((q) => rootedBy(q, by)) }) }
  })
}
