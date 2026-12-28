import { hash } from '../../base/math'
import type { Prize } from '../loads/carry.constants'
import type { Box, Plan, Spot } from '../plans/plan'
import type { Lone } from '../plans/plans'
import { CABLE } from './faults.constants'
import { LOW, PLACES, type Hangs, type Part, type Stuck } from './places.constants'

export type Is = 'lamp' | 'cable' | 'air' | 'weight' | 'door'

/* One thing that is wrong. */
export interface Fault {
  is: Is
  /* The room that is dead of it; of a door the one behind it. */
  room: number
  /* Where his hand or his flame goes. */
  at: Spot
  /* Where it does him harm: the reach of a cable, a whole room; or the door itself. */
  box: Box
}

/* A room that is dead, and what comes up in it again. */
export interface Dead { room: number; lamps: readonly Spot[]; dims?: number }

/* All that is wrong with one station, and what one finds there. */
export interface Broken {
  faults: readonly Fault[]
  dead: readonly Dead[]
  cells: readonly Spot[]
  /* What the last room gives back once it lives. */
  lock: { room: number; at: Spot; holds: Prize }
}

const WAYS = ['lamp', 'cable', 'air', 'weight'] as const
export const PRIZES: readonly Prize[] = ['heart', 'kit', 'rich']
/* These want a cell. */
export const FED: ReadonlySet<Is> = new Set<Is>(['lamp', 'weight', 'door'])

/* One draw after another out of one number. */
function draws(seed: number): <T>(of: readonly T[]) => T {
  let n = 0
  return (of) => of[Math.floor(hash(seed, 300 + n++) * of.length)]
}

function cableAt({ x, door }: Hangs, { doors }: Pick<Plan, 'doors'>): Pick<Fault, 'at' | 'box'> {
  const sill = doors[door].y1
  return { at: { x, y: sill - 8 }, box: { x0: x - CABLE.wide, x1: x + CABLE.wide, y0: doors[door].y0 - CABLE.over, y1: sill + CABLE.under } }
}

/* The same for the same number, and one can always come to its end: a stuck door has its cell on this side of it, and so has all that is wanted here. */
export function brokenOf(plan: Pick<Plan, 'kind' | 'rooms' | 'doors'>, seed: number): Broken {
  const { stuck, parts, cells } = PLACES[plan.kind as Lone]
  const draw = draws(seed)
  const shut = stuck.length === 0 ? null : draw(stuck)
  const faults: Fault[] = shut === null ? [] : [{ is: 'door', room: shut.door, at: shut.near, box: plan.doors[shut.door] }]
  const last = parts[parts.length - 1]
  let lock = 0
  const left = [...WAYS]
  for (const part of parts) {
    const is = draw(left)
    left.splice(left.indexOf(is), 1)
    const x = draw(lowOf(part, shut))
    lock = last.low.find((k) => k !== x) ?? x
    const room = plan.rooms[part.room]
    faults.push({ is, room: part.room, ...(is === 'cable' ? cableAt(draw(hangsOf(part, shut)), plan) : { at: { x, y: room.y1 - LOW[is] }, box: room }) })
  }
  return {
    faults, dead: parts.map(({ room, lamps, dims }) => ({ room, lamps, dims })), cells: cellsFor(faults, shut, cells, draw),
    lock: { room: last.room, at: { x: lock, y: plan.rooms[last.room].y1 - LOW.lock }, holds: draw(PRIZES) },
  }
}

/* Before a stuck door there is room for its own socket, and nothing that spits. */
const lowOf = ({ low }: Part, shut: Stuck | null): readonly number[] => low.filter((x) => shut === null || Math.abs(x - shut.near.x) > 30)
const hangsOf = ({ room, cables }: Part, shut: Stuck | null): readonly Hangs[] => cables.filter((k) => shut === null || k.door !== shut.door || !shut.before.includes(room))

function cellsFor(faults: readonly Fault[], shut: Stuck | null, places: readonly { room: number; at: Spot }[], draw: ReturnType<typeof draws>): Spot[] {
  const free = [...places]
  return faults.filter((k) => FED.has(k.is)).map((k, n) => {
    const here = shut !== null && (k.is === 'door' || shut.before.includes(k.room))
    /* None lies right beside what wants it. */
    const fits = free.filter((c) => (!here || shut.before.includes(c.room)) && Math.hypot(c.at.x - k.at.x, c.at.y - k.at.y) > 34)
    /* The first is always inside: nobody has to guess that he must go out for it. */
    const within = n === 0 ? fits.filter((c) => c.room >= 0) : []
    const one = draw(within.length > 0 ? within : fits)
    free.splice(free.indexOf(one), 1)
    return one.at
  })
}
