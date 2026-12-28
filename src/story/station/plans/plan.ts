import type { Drawn } from '../view/sprites'
import type { Load } from '../loads/carry.constants'
import type { Frame, Plate } from '../look/plate'
import type { Dim, Weighs } from '../weight/weight.constants'

/* The post that watched, the small one that called home, the yard of a people among the stars, and one whose people are gone. */
export type Kind = 'watch' | 'relay' | 'yard' | 'husk'

export interface Spot { x: number; y: number }
export interface Box { x0: number; y0: number; x1: number; y1: number }

/* A room as one sees it from the side: a box, and of that only what lies in a circle where it is round. */
export interface Room extends Box { round?: { x: number; y: number; r: number } }

/* Something hard, told column by column: where it begins and where it ends. */
export interface Hard { x0: number; x1: number; top(x: number): number; foot(x: number): number }

export interface Mast { x0: number; y0: number; x1: number; y1: number }

/* Where his ship lies, and where his soles are when he has just stepped out of her. */
export interface Lies extends Spot { out: number; sole: number }

/* Her clamp, and how long she is there. */
export interface Dock extends Lies { len: number }

/* What makes a relay speak again: where the tip of its rod belongs, and what then lights up in its room. */
export interface Calls { rod: Mast; socket: Spot; foot: Spot; glass: Spot & { r: number }; lamp: Spot }

/* What is painted once, a little at a time: what stays when the wall opens, what goes with it, what lies over both, and the rooms. */
export interface Lays {
  frame(p: Plate): Generator<void>
  shell(p: Plate): Generator<void>
  trim(p: Plate): void
  rooms(p: Plate): Generator<void>
}

/* What one walks on, leaps from and holds on to out in space, in cells of its own: x to the right, y down. */
export interface Ground {
  box: Frame
  dock: Lies
  hard: readonly Hard[]
  rooms: readonly Room[]
  /* What one goes through; the first one leads outside. */
  doors: readonly Box[]
  /* A mast to climb, from its foot to its tip. */
  mast: Mast | null
  /* Where one is set down who was last on his feet inside. */
  wayOut: Spot
  weighs: Weighs
  /* The rooms that are all dark. */
  gloom?: readonly Dim[]
  /* Where the small one waits that fetches him, or null where his own ship must do it. */
  small: Spot | null
  /* Where it holds him everywhere the same, whatever is above or below him. */
  hold?: Box
  /* Open from above, and nothing weighs in it: he walks over its rim and sinks to its floor. */
  shaft?: Box
  /* The top of what one sees of it there, if that is a thing one can only stand on, not in. */
  back?(x: number, y: number): number | null
}

/* All that makes one station unlike another. */
export interface Plan extends Ground {
  kind: Kind
  dock: Dock
  mast: Mast
  /* What can be taken from there. */
  loads: Partial<Record<Exclude<Load, 'small'>, Spot>>
  adrift: readonly { is: Drawn; x: number; y: number; r: number }[]
  /* What stands in the middle of the picture from outside, and within. */
  eyes: Spot
  near: Spot
  /* The lamp that still burns. */
  lamp: Spot
  /* What a click for it takes in from the ship, about its middle. */
  aimed: Spot
  calls?: Calls
  /* So large that she comes to rest at this share of its size before it is there cell for cell. */
  rests?: number
  /* How much of the dark one sees in the rooms. */
  dark(x: number, y: number): number
}

/* One that stays as it is: all of it is painted once. */
export interface StillPlan extends Plan { kind: Exclude<Kind, 'yard'>; lays: Lays }

export const block = (x0: number, y0: number, x1: number, y1: number): Hard => ({ x0, x1, top: () => y0, foot: () => y1 })

/* A round body along x about the row `y`, from one half width to another. */
export function cone(x0: number, x1: number, y: number, r0: number, r1: number): Hard {
  const r = (x: number): number => r0 + ((r1 - r0) * (x - x0)) / (x1 - x0)
  return { x0, x1, top: (x) => y - r(x), foot: (x) => y + r(x) }
}

export function globe(x: number, y: number, r: number): Hard {
  const h = (i: number): number => Math.sqrt(Math.max(0, r * r - (i + 0.5 - x) ** 2))
  return { x0: x - r, x1: x + r, top: (i) => y - h(i), foot: (i) => y + h(i) }
}

/* A bar, more along than up, `wide` cells through. */
export function beam(x0: number, y0: number, x1: number, y1: number, wide: number): Hard {
  const mid = (x: number): number => Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0))
  return { x0, x1, top: (x) => mid(x) - Math.floor(wide / 2), foot: (x) => mid(x) + Math.ceil(wide / 2) }
}

export const inBox = ({ x0, y0, x1, y1 }: Box, x: number, y: number): boolean => x >= x0 && x < x1 && y >= y0 && y < y1
export const inRoom = (r: Room, x: number, y: number): boolean => inBox(r, x, y) && (r.round === undefined || (x + 0.5 - r.round.x) ** 2 + (y + 0.5 - r.round.y) ** 2 < r.round.r ** 2)
/* In one of its rooms or on the way from one to another. */
export const inHollow = ({ rooms, doors }: Pick<Plan, 'rooms' | 'doors'>, x: number, y: number): boolean => rooms.some((r) => inRoom(r, x, y)) || doors.some((d) => inBox(d, x, y))
