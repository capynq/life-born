import type { Field } from '../land/field'
import type { Landform } from '../land/landform'
import type { TownPlan } from '../plan/lots'

/* What stands of a town at one moment: per lot of the plan, whether it is built on, the age its house is of and how much of it stands. */
export interface Stand {
  family: number
  /* The age the people live in now. */
  era: number
  gravity: number
  /* The age it had reached at its height: later than `era` where a Fall threw it back. */
  was: number
  /* What ended the town (types.ts CAUSE), none while it lives, and how far the green has come over what fell, 0 to 1. */
  cause: number
  green: number
  /* Lots people live on, the first of `count`. */
  peopled: number
  /* Lots reached so far, in the plan's order, and the straight distance most of them lie within. */
  count: number
  reach: number
  status: Uint8Array
  eras: Uint8Array
  rise: Float32Array
}

/* What the bake of a town works on: its field, its land, its plan, and which cells are used so far. */
export interface Site {
  f: Field
  land: Landform
  plan: TownPlan
  town: Stand
  used: Uint8Array
  /* What hangs over the ground on nothing under it, by what it belongs to: the arms of cranes, lines, banners. */
  air: Map<number, AirDot[]>
}

export interface AirDot {
  x: number
  y: number
  z: number
  mat: number
}

export const USED = { free: 0, way: 1, yard: 2, field: 3 } as const

/* Owners of what is no house: they start past the last lot. */
export const OWNER = { pier: 1000, stall: 1100, boat: 1200, landmark: 1400, wall: 1500, farm: 5000, great: 1750, tree: 9000 } as const

/* What a town as a whole has come to beside its houses: its landmark, its wall, the new town's place, its parks. */
export function gainsOf(plan: TownPlan, count: number): number {
  return (count > 2 ? 1 : 0) + (count >= plan.walled * WALLED_AT ? 1 : 0) + (count > plan.crown.walk ? 1 : 0) + plan.parks.reduce((n, c) => n + (count > c.walk ? 1 : 0), 0)
}

/* The part of the ground inside the wall that is filled when the wall goes up. */
export const WALLED_AT = 0.62

export function reachOf(plan: { d: Float32Array }, count: number): number {
  const near = Array.from(plan.d.subarray(0, count)).sort((a, b) => a - b)
  return near.length === 0 ? 6 : near[Math.floor((near.length - 1) * 0.9)]
}
