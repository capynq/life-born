import { clamp, hash, wrap, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { between } from '../../base/tint'
import type { Here } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import { ringOf } from '../../land/near/rings'
import { VOLT } from '../rod.constants'
import type { Storm } from '../storm/storm'
import { CLOUD, RAIN, SKY, STRIKES } from '../storm/storm.constants'
import { crawls } from './paintArcs'
import type { Spot } from '../arcs/arcs'
import { Billow, DEEP } from './billow'
import { dimmed } from './dimmed'

const billows = new WeakMap<Storm, Billow>()
/* How much of the cloud is left where he stands behind it. */
const BEHIND = 0.3
/* How far a far storm is seen at the picture's rim. */
const RIM = { r: 70, from: 900 } as const

const seenFrom = (p: Screen, x: number, y: number): boolean => x > -CLOUD.rx && x < p.w + CLOUD.rx && y > -CLOUD.ry - 30 && y < p.h + CLOUD.up + DEEP

/* Its shade on the land, which from near the ground is laid with, and where the next lightning will strike. */
export function paintStormUnder(p: Screen, here: Here, storm: Storm): void {
  const { at, coming, t } = storm
  const x = here.x(at.col)
  const y = here.flat(at.row)
  if (p.fine === 1 && seenFrom(p, x, y)) {
    dimmed(p, x, y, storm.whole)
  }
  if (coming !== null) {
    const X = here.x(coming.at.col)
    const Y = here.y(coming.at.row, coming.at.col)
    const near = 1 - coming.s / STRIKES.tells
    const r = 16 - 11 * near
    ringOf(p, { x: X, y: Y, rx: r, ry: r * 0.55, dashes: 7, much: 0.55, turned: t * 3 }, VOLT.own, 0.3 + 0.5 * near)
    crawls(p, X, Y - 5, 4 + 3 * near, 0.3 + 0.6 * near, t)
  }
}

/* The cloud over it with its rain; from afar only its light at the rim of the picture. `him`: where he stands on the screen. */
export function paintStormOver(p: Screen, here: Here, storm: Storm, look: { dry: boolean; flash: number; him: Spot }): void {
  const x = here.x(storm.at.col)
  const y = here.flat(storm.at.row)
  if (!seenFrom(p, x, y)) {
    const d = Math.hypot(x - p.w / 2, y - p.h / 2)
    p.glow(clamp(x, 0, p.w), clamp(y - CLOUD.up * 0.5, 0, p.h), RIM.r, VOLT.own, look.flash * 0.7 * clamp(1.3 - d / RIM.from), 6)
    return
  }
  falls(p, here, storm, look.dry)
  cloud(p, { x, y: y - CLOUD.up }, storm, look)
}

function cloud(p: Screen, { x, y }: Spot, storm: Storm, { flash, him }: { flash: number; him: Spot }): void {
  const billow = billows.get(storm) ?? new Billow(storm.seed % 997)
  billows.set(storm, billow)
  billow.drifts(storm.t, storm.whole)
  const hides = 1 - Math.hypot((him.x - x) / CLOUD.rx, (him.y - 14 - y) / (DEEP + 14))
  const inks: readonly RGB[] = [SKY.deep, SKY.mid, SKY.pale].map((c) => between(c, VOLT.own, flash * 0.55))
  billow.lay(p, x, y, inks, CLOUD.thick + (BEHIND - CLOUD.thick) * clamp(hides * 3))
}

/* Rain aslant under it, or blown dust where nothing falls. */
function falls(p: Screen, here: Here, storm: Storm, dry: boolean): void {
  const { at, t } = storm
  const c = dry ? SKY.dust : SKY.rain
  const few = p instanceof NearScreen ? 0.7 : 1
  const lean = dry ? 1.6 : 0.35
  for (let k = 0; k < RAIN.n * few * storm.whole; k++) {
    const beat = t * (RAIN.pace / CLOUD.up) * (0.85 + 0.3 * hash(k, 971)) * (dry ? 0.45 : 1) + hash(k, 972)
    const turn = Math.floor(beat)
    const f = beat - turn
    const [u, v] = [hash(k + turn * 7, 973) * 2 - 1, hash(k + turn * 7, 974) * 2 - 1]
    if (u * u + v * v > 0.8) {
      continue
    }
    const foot = { x: here.x(at.col + u * CLOUD.rx), y: here.flat(at.row + v * CLOUD.ry * 0.9) }
    const up = (1 - f) * CLOUD.up * 0.9
    const X = foot.x + up * lean
    const Y = foot.y - up
    if (X > -10 && X < p.w + 10 && Y > -10 && Y < p.h + 10) {
      p.beam(X, Y, X + RAIN.long * lean, Y - RAIN.long, c, dry ? 0.16 : 0.3)
      if (!dry && f > 0.9) {
        const r = wrap(f * 30, 3) + 0.7
        ringOf(p, { x: foot.x, y: foot.y, rx: r, ry: r * 0.5 }, c, 0.35)
      }
    }
  }
}
