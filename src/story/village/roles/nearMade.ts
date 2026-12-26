import { hash, type RGB } from '../../base/math'
import type { Ground } from '../../land/ground/ground'
import type { Cell, Here } from '../../land/here'
import { shadeInk } from '../../land/near/figure/cast'
import { hiddenBy } from '../../land/near/figure/hidden'
import { Puppet } from '../../land/near/figure/puppet'
import type { Stuff } from '../../land/near/figure/stuff'
import type { NearScreen } from '../../land/near/nearScreen'
import { EDGE } from '../folk/folk.constants'
import { dyed } from '../folk/near/clothes'
import { bloom } from '../folk/near/tools'
import { WORN, WROUGHT } from '../folk/near/villager.constants'
import { EMBERS, HAFT, LEAF, PLANT } from './roles.constants'

const LINE = shadeInk(EDGE, 0.7)
const ROOM = { wide: 6, high: 16, low: 3 } as const
const EARTH = dyed([112, 78, 54], [72, 48, 38])
const BLOCK = dyed(HAFT, [68, 42, 34])
const GREEN = dyed(LEAF[0], LEAF[1])
const STEM = dyed(LEAF[1], [36, 92, 48])

/* What stands in its place: drawn once for each nearness, as long as `grown` changes, and when the ground is made anew: it is lit and hidden by that one. */
interface Still {
  readonly puppet: Puppet
  fine: number
  grown: number
  ground: Ground | null
}
const known = new WeakMap<Cell, Still>()

function paintStill(p: NearScreen, at: Cell, here: Here, grown: number, draw: (k: Puppet) => void): void {
  const [X, Y] = [here.x(at.col), here.y(at.row, at.col)]
  const { ground } = here
  if (ground === null || X < -ROOM.wide || X > p.w + ROOM.wide || Y < -ROOM.low || Y > p.h + ROOM.high) {
    return
  }
  const one = known.get(at) ?? { puppet: new Puppet(), fine: 0, grown: -1, ground: null }
  known.set(at, one)
  const { puppet } = one
  const { fine } = p
  const [x, y] = [Math.round(X), Math.round(Y)]
  if (one.fine !== fine || one.grown !== grown || one.ground !== ground) {
    one.fine = fine
    one.grown = grown
    one.ground = ground
    const { sun } = ground
    puppet.begin(fine, ROOM.wide, ROOM.high, ROOM.low, { x: sun.x * 0.75, u: 0.85, d: sun.y * 0.45 + 0.6 })
    draw(puppet)
    puppet.finish(LINE)
    puppet.cut(hiddenBy(here, x, y, Math.round(at.row)))
  }
  p.carry(X, Y, () => p.blit(x, y, puppet.left + (fine >> 1), puppet.top + fine, puppet))
}

/* On a block of wood, its horn to the right, its face bright from the blows. */
export function nearAnvil(p: NearScreen, at: Cell, here: Here): void {
  paintStill(p, at, here, 0, (k) => {
    k.limb({ x: -1.3, u: 1, d: 0 }, { x: 1.3, u: 1, d: 0 }, 1.5, 1.5, BLOCK)
    k.limb({ x: 0, u: 2, d: 0.3 }, { x: 0, u: 3, d: 0.3 }, 1.3, 0.9, WROUGHT)
    k.limb({ x: -2.3, u: 3.6, d: 0.3 }, { x: 1.4, u: 3.6, d: 0.3 }, 1, 1, WROUGHT)
    k.limb({ x: 1.4, u: 3.8, d: 0.3 }, { x: 4, u: 4.1, d: 0.3 }, 0.85, 0.25, WROUGHT)
    k.limb({ x: -2.7, u: 4.5, d: 0.5 }, { x: 1.6, u: 4.5, d: 0.5 }, 0.42, 0.42, WORN)
  })
}

const STEPS = 24
const petals = new Map<RGB, Stuff>()

/* It comes up out of a small heap of earth: its stem, its leaves, then it opens. `f` is how far it is, `dye` the ink of its flower. */
export function nearPlant(p: NearScreen, at: Cell & { n: number }, here: Here, f: number, dye: RGB): void {
  const ink = petals.get(dye) ?? dyed(dye, [dye[0] * 0.68, dye[1] * 0.62, dye[2] * 0.72])
  petals.set(dye, ink)
  const g = Math.round(f * STEPS) / STEPS
  paintStill(p, at, here, g, (k) => {
    k.ball({ x: 0, u: 0.1, d: 0 }, 2.3, 0.42, EARTH)
    const high = (PLANT.stem + (at.n % PLANT.more)) * Math.min(1, g * 1.5)
    const lean = (hash(at.n, 71) - 0.5) * 2.2
    const mid = { x: lean * 0.15, u: high * 0.5, d: 0.2 }
    const top = { x: lean, u: high, d: 0.4 }
    k.limb({ x: 0, u: 0.4, d: 0.2 }, mid, 0.36, 0.32, STEM)
    k.limb(mid, top, 0.32, 0.28, STEM)
    const leaf = Math.min(1, Math.max(0, g - 0.25) * 2.4)
    for (const [side, low] of leaf === 0 ? [] : [[-1, 0.28], [1, 0.42], [-1, 0.6]]) {
      const from = { x: lean * low * 0.3, u: high * low, d: 0.3 }
      k.limb(from, { x: from.x + side * 1.5 * leaf, u: from.u + 0.7, d: 0.7 }, 0.24, 0.62 * leaf, GREEN)
      k.limb({ x: from.x + side * 1.5 * leaf, u: from.u + 0.7, d: 0.7 }, { x: from.x + side * 2.7 * leaf, u: from.u + 0.5, d: 0.8 }, 0.62 * leaf, 0.12, GREEN)
    }
    const open = Math.min(1, Math.max(0, g - 0.65) * 3)
    if (open > 0) {
      bloom(k, { ...top, u: top.u + 0.3, d: 1 }, 1.35 * open, ink)
    }
  })
}

/* A bed of coals in the dark of the workshop, brighter and darker by turns. */
export function nearEmbers(p: NearScreen, x: number, y: number, a: number): void {
  p.shed(x - 4, y - 6, x + 4, y + 1, EMBERS[0], (u, v) => a * 0.75 * Math.max(0, 1 - Math.hypot((u - x) / 4, (v - y + 2.4) / 3)))
  p.spread(x - 2, y - 4, x + 2, y - 1, a, (u, v, grain) => {
    const d = Math.hypot((u - x) / 1.9, (v - y + 1.9) / 1.05)
    const coal = hash(Math.round((u - x) * 2.6) + 9, Math.round((v - y) * 2.9) + 5)
    return d > 1 ? null : coal + grain * 0.2 > 0.75 ? EMBERS[1] : coal > 0.3 ? EMBERS[0] : [150, 48, 30]
  })
}
