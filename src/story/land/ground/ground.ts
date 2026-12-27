import type { Stroll } from '../../hands/yard/scraps'
import type { RigPrep } from '../../../render/closeBodyRig'
import type { AgesAsk } from '../aboard/ages/ages'
import type { PlaceKind } from '../../grow/places'
import type { Cell } from '../here'
import type { Given } from '../../village/gifts'
import type { Hamlet, People, Rooted } from '../../village/village'
import type { KeptRiver, Held } from '../../river/keep/course'
import type { Islet, Yonder, YonderAsk } from '../../yonder/yonder'

/* A stone that lies about, in cells of the ground. */
export interface Stone {
  col: number
  row: number
  r: number
}

/* A tree by its foot, and how high its crown stands. */
export interface Tree {
  col: number
  row: number
  high: number
  kind: number
}

/* The way to the sun: right, toward the viewer, up. */
export interface SunWay {
  x: number
  y: number
  z: number
}

export interface Lit {
  side: number
  up: number
}

/* The ground under the boots, made once in a worker from the world's own cells about the place she lands on. */
export interface Ground {
  w: number
  h: number
  rows: number
  /* What each cell of the picture is and how it is lit; a lut makes its colour. */
  tones: Uint16Array
  /* Its picture as it was last laid, in colours. */
  ink: Uint32Array
  bare: Uint32Array
  green: Uint32Array
  /* The cell of the field a cell of the picture shows, and how high each cell of the field is. */
  cell: Int32Array
  top: Int16Array
  /* The same without the trees: where the boots go. */
  floor: Int16Array
  wet: Uint8Array
  /* Twice the distance to the shoreline, on land and in water alike. */
  shore: Uint8Array
  /* How soon life takes a cell, 0 never to 255 at once: water and wet ground first, ragged at its edge. */
  soon: Uint8Array
  /* The cell of the world's map she stands on. */
  spot: number
  /* Where its corner lies in the picture of the whole world; what is laid by a pattern goes by that, and goes on from ground to ground. */
  at: Cell
  sun: SunWay
  /* The sun it was lit by: its way over the ground and its height. */
  light: Lit
  dust: readonly [number, number, number]
  dry: boolean
  airless: boolean
  molten: boolean
  stones: Stone[]
  trees: Tree[]
  /* The villages that stand on it. */
  hamlets: Hamlet[]
  /* What is left of those that fell. */
  ruins: Hamlet[]
  /* Where one can walk to from each village, in the order of `hamlets`: found with the ground, for it takes long. */
  strolls?: Stroll[][]
  /* The cleft and what lies about it, where there is one. */
  yonder?: Yonder
  /* Small islands off the shores. */
  isles?: Islet[]
  /* A lake in its hills that a stone still holds back; its water is not laid. */
  lake?: Held
  /* The numbers of the rivers that were laid with it. */
  laid?: number[]
  /* Life covers its land by itself. */
  bears?: boolean
  /* What the place itself is rich in, as the marks on the world's disc tell. */
  holds: PlaceKind | null
  /* How far the heat that will end its life shows, 0 to 1; set by the page as the years pass. */
  heat?: number
  /* Once that heat has drawn the water back: how deep it lay before, and how far it has gone, in the measure of `shore`. */
  sea?: Uint8Array
  ebb?: number
  /* Where its middle lies in the sea: the cell of the world with the nearest shore. */
  landfall?: number
}

export interface GroundAsk {
  key: number
  prep: RigPrep
  /* The cell of the world's map, row * cols + col; `find` lets her come down on the nearest shore instead. */
  cell: number
  find: boolean
  /* Who lives on this world, if anyone does. */
  people: People | null
  /* She sees where iron and gleaming things lie, and comes down there when one points at it. */
  marks?: boolean
  /* Else, with `find`, she comes down here, where something waits. */
  home?: number | null
  /* The way over the screen to the sun, the game's time, and how far the world is turned beside its own spin: how it hangs and is lit. */
  light: { x: number; y: number }
  time: number
  turn: number
  /* Where she stands by now: no tree comes up there. */
  ship?: Cell
  /* What was given to the villages of old. */
  given?: Given
  /* The villages and ruins that lie here already: they stay where they are. */
  known?: readonly Rooted[]
  /* Where she stands by now: whatever they build or sow they leave her that place, and no new village comes close. */
  stood?: Cell | null
  yonder?: YonderAsk
  /* The rivers that were made on this world, each with its ground. */
  rivers?: readonly KeptRiver[]
  /* The spot she came down on: even in the open sea a little of it is dry, from every ground. Where none is told it is this one. */
  isle?: number | null
  /* The spots of this world where he did what lasts: from every ground the land there is as it was then. */
  worked?: readonly number[]
  /* The villages she knew before this ground was first made, as they lie on it. */
  before?: readonly Rooted[]
  /* The sun it is lit by, where it goes on from another ground. */
  sun?: Lit | null
}

/* All that can be asked of the worker. */
export type DeskAsk = (GroundAsk & { kind: 'ground' | 'beside' }) | (AgesAsk & { kind: 'ages' })

/* It cannot be made. */
export interface GroundLost {
  kind: 'lost'
  of: DeskAsk['kind']
  key: number
}

/* `beside`: not the one under her, but the next she flies to. */
export interface GroundMade {
  kind: 'ground' | 'beside'
  key: number
  ground: Ground
}
