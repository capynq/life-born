import type { Field } from './field'
import type { World } from './storySystem'

interface At { readonly x: number; readonly y: number }

/* What a hand can draw a ship alongside of: a place that goes with its world, or with the belt it is in, where space holds still about her, and to which the view sinks. */
export interface Anchor {
  /* None in open space. */
  readonly world: World | null
  x: number
  y: number
  vx: number
  vy: number
  /* How near she is to it, 0 to 1, as the view has it. */
  readonly near: number
  /* She lies at it, or is drawn to it. */
  readonly holds: boolean
  /* She has seen it, so that it stands in the view of the whole system. */
  readonly known: boolean
  /* How large things are there once she is near, 1 for their own cells. */
  readonly scale: number
  /* With its world, wherever that is `t` seconds after she came. */
  move(t: number): void
  /* What it makes of space about it. */
  calm(x: number, y: number, speed: number, out: Field): void
  /* It feels for her, and has her once she is there. */
  hold(ship: { x: number; y: number; vx: number; vy: number; heading: number; turn: number }, dt: number): void
  /* How large it is in a picture of that zoom, 1 for its own cells, and where its middle is in space. */
  size(zoom: number): number
  middle(zoom: number): { x: number; y: number }
  /* Where she has to go when one points there, null when it is not meant or a world's disc is drawn nearer to the pointer, `bare` cells off. That place moves on with it. */
  aimed(x: number, y: number, zoom: number, bare: number): At | null
  /* The view as it is without it goes in, and comes out closer; one that is drawn back (`out` below 1) is let go. */
  bend(view: { x: number; y: number; zoom: number; readonly out: number }, w: number, h: number): void
}

/* She lies at one of them, or is drawn to it. */
export const moored = (anchors: readonly Anchor[]): boolean => anchors.some((a) => a.holds)

/* How near she is to any of them. */
export function nearestOf(anchors: readonly Anchor[]): number {
  let near = 0
  for (const a of anchors) {
    near = Math.max(near, a.near)
  }
  return near
}

/* How large things are at the one she is nearest to. */
export function scaleOf(anchors: readonly Anchor[]): number {
  let at: Anchor | null = null
  for (const a of anchors) {
    at = at === null || a.near > at.near ? a : at
  }
  return at?.scale ?? 1
}
