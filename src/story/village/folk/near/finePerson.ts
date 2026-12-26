import { packed } from '../../../base/math'
import type { SunWay } from '../../../land/ground/ground'
import type { Here } from '../../../land/here'
import { paintCast, shadeInk } from '../../../land/near/figure/cast'
import { hiddenBy } from '../../../land/near/figure/hidden'
import { Puppet } from '../../../land/near/figure/puppet'
import type { NearScreen } from '../../../land/near/nearScreen'
import { SHINE } from '../../roles/roles.constants'
import { EDGE, SHADE } from '../folk.constants'
import type { Person } from '../person'
import { Stance } from './stance'
import { Villager } from './villager'
import { CAST, LAID, ROOM } from './villager.constants'

const LINE = shadeInk(EDGE, 0.7)
const SHADED = shadeInk(SHADE, CAST.much)
const CHILD_CAST = { ...CAST, long: CAST.long * 0.6, body: CAST.body * 0.6, head: CAST.head * 0.8 }

/* One of them as he was last drawn: every other frame, in turns, for there may be many. */
interface Drawn {
  readonly stance: Stance
  readonly puppet: Puppet
  turn: number
  fine: number
}

const villager = new Villager()
const known = new WeakMap<Person, Drawn>()

function drawnOf(q: Person): Drawn {
  let one = known.get(q)
  if (one === undefined) {
    one = { stance: new Stance(q), puppet: new Puppet(), turn: q.id, fine: 0 }
    known.set(q, one)
  }
  return one
}

export interface Stood {
  /* The cell between the feet, and how deep they are in the water. */
  x: number
  y: number
  sunk: number
  share: number
  t: number
}

/* One of a village from near, over the small drawing as far as he has taken over. */
export function paintFine(p: NearScreen, q: Person, here: Here, sun: SunWay, { x, y, sunk, share, t }: Stood): void {
  const { up, lit } = q.hop
  const one = drawnOf(q)
  const { puppet, stance } = one
  const { fine } = p
  const low = y + sunk
  const row = Math.round(q.row)
  if (one.fine !== fine || (one.turn++ & 1) === 0) {
    one.fine = fine
    stance.step(q, t)
    villager.beat = t + q.id * 0.3
    puppet.begin(fine, ROOM.wide, ROOM.high, ROOM.low, { x: sun.x * 0.75, u: 0.85, d: sun.y * 0.45 + 0.6 })
    villager.draw(puppet, q, stance)
    puppet.finish(LINE)
    if (q.role !== null && lit > 0) {
      const [r, g, b] = SHINE[q.role][0]
      puppet.light(packed(r, g, b), lit)
    }
    const hides = hiddenBy(here, x, low, row)
    puppet.cut((a, b, i, j) => (sunk > 0 && b > -sunk) || hides(a, b - up, i, j))
  }
  paintCast(p, here, { x, y, row }, sun, q.lies ? LAID : q.looks.child ? CHILD_CAST : CAST, SHADED, share)
  p.blit(x, low, puppet.left + (fine >> 1), puppet.top + fine - Math.round(up * fine), puppet, share)
}
