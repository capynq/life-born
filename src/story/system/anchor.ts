import type { Field } from './field'
import type { World } from './storySystem'

/* What a hand can draw a ship alongside of: a place that goes with its world, where space holds still about her, and to which the view sinks. */
export interface Anchor {
  readonly world: World
  x: number
  y: number
  vx: number
  vy: number
  /* How near she is to it, 0 to 1, as the view has it. */
  readonly near: number
  /* With its world, wherever that is by now. */
  move(): void
  /* What it makes of space about it. */
  calm(x: number, y: number, speed: number, out: Field): void
  /* She lies at it, or is drawn to it. */
  hold(ship: { x: number; y: number; vx: number; vy: number; heading: number; turn: number }, dt: number): void
  /* How large it is in a picture of that zoom, 1 for its own cells, and where its middle is in space. */
  size(zoom: number): number
  middle(zoom: number): { x: number; y: number }
  /* How far beside it a place in space is, in cells of that picture; endless if it is not meant when one points there. */
  gap(x: number, y: number, zoom: number): number
  /* The view as it is without it goes in, and comes out closer; one that the map draws back (`far` below 1) is let go. */
  bend(view: { x: number; y: number; zoom: number; far: number }, w: number, h: number): void
}
