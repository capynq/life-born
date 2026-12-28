import { smooth } from '../../../base/math'
import type { SunWay } from '../../ground/ground'
import type { Here } from '../../here'
import type { Pilot } from '../../pilot/pilot'
import { OUTLINE, SHADOW } from '../../pilot/pilot.constants'
import type { NearScreen } from '../nearScreen'
import { paintCast, shadeInk } from './cast'
import { CAST, ROOM, TAKES } from './figure.constants'
import { hiddenBy } from './hidden'
import { Hero } from './hero'
import { Pose, type Hold } from './pose'
import { Puppet } from './puppet'

const EDGE = shadeInk(OUTLINE, 0.8)
const SHADE = shadeInk(SHADOW, 0.34)

/* How much of him is the fine drawing at this nearness. */
export const taken = (close: number): number => smooth(TAKES.from, TAKES.to, close)

/* The water's edge bulges round him. */
const WATER = 0.7

const puppet = new Puppet()
const pose = new Pose()
const hero = new Hero()

/* What of the pilot the ground hides is asked cell by cell: `lost` for one of the screen. */
export interface Stood {
  /* The cell between his boots, and how deep he stands in the water. */
  x: number
  y: number
  sunk: number
  share: number
  t: number
  hold: Hold | null
}

/* The pilot from near, over the small drawing of him as far as he has taken over. */
export function paintHero(p: NearScreen, q: Pilot, here: Here, sun: SunWay, { x, y, sunk, share, t, hold }: Stood): void {
  const { fine } = p
  const row = Math.round(q.row)
  pose.step(q, t, hold === null ? null : { ...hold, up: hold.up + sunk })
  puppet.begin(fine, ROOM.wide, q.suit?.spread === true ? ROOM.over : ROOM.high, ROOM.low, { x: sun.x * 0.75, u: 0.85, d: sun.y * 0.45 + 0.6 })
  hero.draw(puppet, q, pose)
  puppet.finish(EDGE)
  const low = y + sunk
  const hides = hiddenBy(here, x, low, row)
  puppet.cut((a, b, i, j) => {
    if (sunk > 0 && b > WATER * Math.sqrt(Math.max(0, 1 - (a / ROOM.wide) ** 2)) - sunk) {
      return true
    }
    return hides(a, b, i, j)
  })
  if (q.climb === 0) {
    paintCast(p, here, { x, y: y + Math.round(q.hop), row }, sun, CAST, SHADE, share)
  }
  p.blit(x, low, puppet.left + (fine >> 1), puppet.top + fine, puppet, share)
}
