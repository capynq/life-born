import type { Field } from '../../../render/closer/land/field'
import type { TableNoise } from '../../../render/closer/land/noise'
import { hash32 } from '../../../sim/rng'
import { familyOf, type WorldLook } from '../../../render/closer/fromWorld'
import { PURPOSE } from '../../../systems/world/config'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { GroundWorld } from '../../land/ground/groundWorld'
import { placeOnGround } from '../../land/spread'
import { keyOf, NOTHING, type Given } from '../gifts'
import { overHut, overPlot } from '../homes'
import { inSight } from '../sight'
import type { Hamlet, People, Rooted, Village } from '../village'
import { CLEAR, FELLED, RUINS } from '../village.constants'
import { layHamlet } from './hamlet'
import { clearOf } from './plot'
import { apart, type Lie } from './lie'
import { plantGarden, onKeepsakes, withKeepsakes } from './keepsakes'
import { raiseHamlet } from './raise'
import { raiseRuin } from './ruins'
import { tillLand } from './till'

/* Whether a village needs a place for itself; `r` is how wide the thing is that would stand there. */
export type Taken = (col: number, row: number, r: number) => boolean

export interface Laid {
  hamlets: Hamlet[]
  /* What is left of those that fell; nobody lives there. */
  ruins: Hamlet[]
  taken: Taken
  /* Where they have felled the wood for their houses and fires; a tree is left here and there. */
  felled: (col: number, row: number) => boolean
}

const FREE: Laid = { hamlets: [], ruins: [], taken: () => false, felled: () => false }

function takenBy(h: Hamlet, col: number, row: number, r: number): boolean {
  const { hearth, huts, plots, clearTo } = h
  const at = { col, row }
  if (onKeepsakes(h.keepsakes, at, r + 4) || apart(at, hearth) < CLEAR.hearth + r || huts.some((k) => apart(at, k) < k.r + CLEAR.hut + r || apart(at, k.out) < CLEAR.out + r) || plots.some((p) => !clearOf(p, at, CLEAR.plot + r))) {
    return true
  }
  /* The way to the water. */
  if (clearTo === null) {
    return false
  }
  const x = clearTo.col - hearth.col
  const y = (clearTo.row - hearth.row) / FORE
  const long = x * x + y * y || 1
  const k = Math.max(0, Math.min(1, ((col - hearth.col) * x + ((row - hearth.row) / FORE) * y) / long))
  return apart(at, { col: hearth.col + x * k, row: hearth.row + y * k * FORE }) < CLEAR.way + r
}

/* Who lives where, and about which fires some of them live already. */
interface Settled {
  people: People | null
  spot: number
  known: readonly Rooted[]
  /* Where she stands by now: nobody builds over her, and no new village settles close to her. */
  stood: Cell | null
  /* What was given to each before this age. */
  given?: Given
}

/* One that is to be laid out, and where its fire is if it has one here. */
interface Due {
  v: Village
  to: Hamlet[]
  kept: Rooted | null
}

/* Each fire is one's alone: a town and a ruin can bear the same number. */
function fireOf(fires: Rooted[], { id }: Village): Rooted | null {
  const k = fires.findIndex((q) => q.id === id)
  return k < 0 ? null : fires.splice(k, 1)[0]
}

/* Those that lie here already have their place before any new one. */
const oldFirst = (all: readonly Due[]): Due[] => [...all.filter((k) => k.kept !== null), ...all.filter((k) => k.kept === null)]

/* The village without what would stand where she does. */
const leaving = (h: Hamlet, at: Cell): Hamlet => ({ ...h, huts: h.huts.filter((k) => !overHut(k, at)), plots: h.plots.filter((p) => !overPlot(p, at)) })

/* Lays out the villages that stand on this ground and works their land, before stones and trees come. */
export function layVillages(f: Field, lie: Lie, noise: TableNoise, world: GroundWorld, { people, spot, known, stood, given = NOTHING }: Settled): Laid {
  if (people === null) {
    return FREE
  }
  /* The style of a people is drawn from these three alone; the rest of a look is not carried to the worker. */
  const family = familyOf({ surface: world.surface, climate: world.climate, land: people.land } as WorldLook)
  const hamlets: Hamlet[] = []
  const ruins: Hamlet[] = []
  const lay = (due: Due): void => {
    const { v, to, kept } = due
    const laid = layHamlet(lie, { at: placeOnGround(spot, v.cell), kept, stood }, v, family, people.seed)
    if (laid !== null && [...hamlets, ...ruins].every((h) => apart(h.hearth, laid.hearth) > h.reach + laid.reach)) {
      const whole = withKeepsakes(lie, laid, heirs.get(v.id) === due ? given[keyOf(people, v)] : undefined, stood)
      to.push(stood === null ? whole : leaving(whole, stood))
    }
  }
  const fires = [...known]
  const alive = oldFirst(inSight(people.villages, spot).map((v) => ({ v, to: hamlets, kept: fireOf(fires, v) })))
  const fallen = oldFirst(inSight(people.ruins, spot).map((v) => ({ v: { ...v, purpose: PURPOSE.capital }, to: ruins, kept: fireOf(fires, v) }))).slice(0, RUINS.most)
  /* What was given to a place belongs to those who live there, and to what is left of a town only where nobody does. */
  const heirs = new Map([...alive, ...fallen].reverse().map((k) => [k.v.id, k]))
  oldFirst([...alive, ...fallen]).forEach(lay)
  hamlets.forEach((h) => tillLand(f, lie, noise, h))
  ruins.forEach((h) => tillLand(f, lie, noise, h, RUINS.left))
  hamlets.forEach((h) => plantGarden(f, lie.wet, h, 1))
  ruins.forEach((h) => plantGarden(f, lie.wet, h, RUINS.left))
  return {
    hamlets, ruins, taken: (col, row, r) => hamlets.some((h) => takenBy(h, col, row, r)) || ruins.some((h) => takenBy(h, col, row, r)),
    felled: (col, row) => hamlets.some((h) => apart({ col, row }, h.hearth) < h.reach + FELLED.out && (hash32(col * 8191 + row, h.seed) & 255) / 256 > FELLED.left),
  }
}

export function raiseVillages(f: Field, { hamlets, ruins }: Pick<Laid, 'hamlets' | 'ruins'>): void {
  hamlets.forEach((h, k) => raiseHamlet(f, h, k))
  ruins.forEach((h, k) => raiseRuin(f, h, hamlets.length + k))
}
