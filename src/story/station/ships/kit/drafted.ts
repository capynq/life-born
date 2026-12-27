import { clamp } from '../../../base/math'
import { Plate } from '../../look/plate'
import { touches } from '../../look/yard/clip'
import type { Hard, Spot } from '../../plans/plan'
import { SHIP_BOX } from '../../plans/yard.constants'
import type { Hull } from '../../yard/growth'
import { GROWS } from '../../yard/growth.constants'
import type { Make, SeatBox } from '../make'
import { guarded } from '../parts/guns'
import { DEPTH, REACH, type Axis, type Draft, type Thing } from './draft'
import { covered, Ridge } from './ridge'
import { skin } from './skin'

/* Where she rests, if she is there: how far to each side a lower place is looked for, how far from her ends, how wide a shoe is, and from how high over its foot she is looked at. */
const RESTS = { at: [640, 920, 1200, 1480], aside: 110, off: 44, half: 20, high: 48 } as const

/* The place near `rest` where what she is made of reaches lowest, by its bounds: under the middle of it. */
function lowNear(draft: Draft, things: readonly Thing[], rest: number): Spot {
  const [main] = draft.bodies
  const to = Math.min(main.x1 - RESTS.off, rest + RESTS.aside)
  const from = Math.min(to, Math.max(main.x0 + RESTS.off, rest - RESTS.aside))
  const best = { x: clamp(rest, from, to), y: -Infinity }
  const look = (x: number, y: number): void => {
    if (y > best.y + 1 || (y > best.y - 1 && Math.abs(x - rest) < Math.abs(best.x - rest))) {
      Object.assign(best, { x, y })
    }
  }
  for (const { x0, x1, y1, z, limb } of things) {
    const x = Math.round((x0 + x1) / 2)
    if (limb !== true && z !== DEPTH.skin && x >= from && x <= to) {
      look(x, y1)
    }
  }
  for (const body of draft.bodies) {
    for (let x = from; x <= to; x += 10) {
      look(x, body.has(x) ? body.footAt(x) : -Infinity)
    }
  }
  return best
}

/* The lowest cell of her over a shoe once she is done: that little of her is painted for it. */
function lowest(things: readonly Thing[], done: Hull, x: number, top: number): number | null {
  const p = new Plate({ left: x - RESTS.half, top, w: RESTS.half * 2, h: SHIP_BOX.top + SHIP_BOX.h - top })
  for (const one of things) {
    if (one.limb !== true && touches(p, one.x0, one.y0, one.x1, one.y1, REACH)) {
      one.lay(p, done)
    }
  }
  const last = p.there.lastIndexOf(1)
  return last < 0 ? null : top + Math.floor(last / p.box.w)
}

function* laid(things: readonly Thing[], p: Plate, hull: Hull): Generator<void> {
  for (const one of things) {
    if (touches(p, one.x0, one.y0, one.x1, one.y1, REACH)) {
      one.lay(p, hull)
      yield
    }
  }
}

/* A drawn ship as the yard needs her: `axis` is the beam she is built along, and how thick it is. */
export function drafted(draft: Draft, axis: Axis): Make {
  const { bodies, bodies: [main], moments, lights } = draft
  const { ribs } = main.plan
  const bays = ribs.length - 1
  draft.keel(axis)
  if (draft.dress.warlike) {
    guarded(draft)
  }
  const way = new Ridge(main)
  const ridge = (x: number): number => way.at(x)
  const bodyOf = (s: number): { ribs: readonly number[]; bay: number } => ({ ribs: bodies[s >> 10].plan.ribs, bay: (s >> 4) & 63 })
  const xOf = (s: number): number => { const { ribs: of, bay } = bodyOf(s); return (of[bay] + of[bay + 1]) / 2 }
  const bayOf = (s: number): number => main.bayAt(xOf(s))
  const tail = (n: number): number => draft.tail(n)
  const seat = (s: number): SeatBox => { const { ribs: of, bay } = bodyOf(s); return { x0: of[bay], x1: of[bay + 1], top: ridge, foot: (x) => ridge(x) + main.back(bay) } }
  draft.things.push(way.beam(draft.dress.bone, (hull) => tail(hull.bays)))
  const things = [...draft.things].sort((a, b) => a.z - b.z)
  const done: Hull = { ship: 0, grown: 1, bays, on: new Set(draft.order(() => false)) }
  const back = draft.backs()
  const hidden = covered(main, things, done, back.map(seat))
  const seen = new Set(back.filter((_, k) => !hidden[k]))
  const isBack = (s: number): boolean => seen.has(s)
  const order = draft.order(isBack)
  const backs = order.filter(isBack).map(xOf)
  const first = Math.max(GROWS.ribs, Math.min(...order.filter(isBack).map(bayOf)) + 1)
  const [least, most] = [Math.min(...backs), Math.max(...backs)]

  function edge({ on, bays: stand }: Hull): number {
    let sum = 0
    for (const s of on) {
      sum += xOf(s) - main.x0
    }
    return clamp(main.x0 + (on.size === 0 ? 0 : (sum / on.size) * 2), least, Math.max(least, Math.min(most, tail(stand) - 24)))
  }
  const hard = (hull: () => Hull): readonly Hard[] => [way.hard(() => tail(hull().bays))]
  const feet: Spot[] = []
  const rests = [...RESTS.at]
  const rest = (): void => {
    const near = lowNear(draft, things, rests.shift() ?? main.x0)
    const y = lowest(things, done, near.x, Math.floor(near.y) - RESTS.high) ?? lowest(things, done, near.x, axis.y)
    if (y !== null) {
      feet.push({ x: near.x, y })
    }
  }
  return {
    x0: main.x0, x1: main.x1, mid: axis.y, bays, first, tail, order, isBack, bayOf, moments, ridge, edge, hard, burns: draft.burns, seat,
    span: (s) => { const { ribs: of, bay } = bodyOf(s); return [of[bay], of[bay + 1] + 14] },
    get feet() {
      while (rests.length > 0) {
        rest()
      }
      return feet
    },
    *settles() {
      while (rests.length > 0) {
        rest()
        yield
      }
    },
    back: (hull, x, y) => (y >= ridge(x) && y < ridge(x) + 60 && x > way.from && x < edge(hull) ? Math.floor(ridge(x)) : null),
    lay: (p, hull) => laid(things, p, hull),
    before: (p, hull) => laid(things.filter(({ z }) => z >= DEPTH.front), p, hull),
    lone: (p, s) => skin(p, bodies[s >> 10], new Set(), s),
    panes: ({ on, grown }) => lights.filter(({ seat, at: when }) => (seat === null ? grown > when : on.has(seat))).map(({ pane }) => pane),
  }
}
