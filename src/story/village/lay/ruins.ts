import { cellAt, ROOF, stampPole, stampPrism, type Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { FORE } from '../../land/ground/ground.constants'
import { cloud } from '../../land/view/puff'
import type { Hamlet, Hut } from '../village'
import { FIRST_OWNER, OWNERS, RUINS, WELL_OWNER } from '../village.constants'
import { raiseKeepsakes } from './keepsakes'
import { apart, cellOf, offBy, xOf, yOf, type Floor } from './lie'
import { raiseHearth } from './raise'

/* A share from 0 to 1, always the same for the same piece of the same house. */
const drawn = (seed: number, k: number): number => hash32(seed, k) / 4294967296

/* A place of a house's edge: along its front, into its depth, and which way the wall runs there. */
interface Edge {
  a: number
  b: number
  turn: number
}

/* All the way round its walls, piece by piece; its front runs along the first of them. */
function edgesOf({ hw, hd }: Hut): Edge[] {
  const { piece } = RUINS
  if (hd === 0) {
    const n = Math.round((Math.PI * 2 * hw) / piece)
    return Array.from({ length: n }, (_, k) => {
      const t = (k / n) * Math.PI * 2
      return { a: Math.cos(t) * hw, b: Math.sin(t) * hw, turn: t + Math.PI / 2 }
    })
  }
  const side = (from: number, to: number, at: (s: number) => Edge): Edge[] => Array.from({ length: Math.floor((to - from) / piece) + 1 }, (_, k) => at(from + k * piece))
  return [
    ...side(-hw, hw, (a) => ({ a, b: hd, turn: 0 })), ...side(-hd, hd, (b) => ({ a: hw, b, turn: Math.PI / 2 })),
    ...side(-hw, hw, (a) => ({ a, b: -hd, turn: 0 })), ...side(-hd, hd, (b) => ({ a: -hw, b, turn: Math.PI / 2 })),
  ]
}

const placeOf = (h: Hut, a: number, b: number): { col: number; row: number } => offBy(h, h.ux * a - h.uy * b, h.uy * a + h.ux * b)

/* What fell in lies where it fell: black where it burnt, stones about it. */
function litter(f: Field, h: Hut): void {
  const far = Math.ceil(h.r * RUINS.spill)
  for (let j = -far; j <= far; j++) {
    for (let i = -far; i <= far; i++) {
      const at = { col: Math.round(h.col + i), row: Math.round(h.row + j * FORE) }
      const own = { col: at.col - Math.round(h.col), row: at.row - Math.round(h.row) }
      const o = cellOf(f, at.col, at.row)
      const d = apart(at, h) / h.r
      const k = drawn(h.seed, own.col * 97 + own.row * 1013)
      if (o < 0 || f.owner[o] !== 0 || d > RUINS.spill) {
        continue
      }
      if (k < RUINS.rubble) {
        f.matTop[o] = M.rubble
      } else {
        const burnt = cloud(own.col * RUINS.patch + h.seed % 211, own.row * RUINS.patch * 1.4) - d * d * RUINS.char.edge
        f.matTop[o] = burnt > RUINS.char.ash ? M.ash : burnt > RUINS.char.from ? M.char : f.matTop[o]
      }
    }
  }
}

/* Walls that stand to a man's knee here and to his breast there, with gaps one can step through. */
function raiseWalls(f: Field, h: Hut, owner: number): void {
  edgesOf(h).forEach(({ a, b, turn }, k) => {
    const stretch = drawn(h.seed, 200 + (k >> 2))
    const at = placeOf(h, a, b)
    const c = cellAt(f, xOf(f, at), yOf(f, at))
    if (stretch > RUINS.stands || c < 0 || apart(at, h.door) < h.r * 0.3) {
      return
    }
    const wall = 1 + Math.round((1 - stretch / RUINS.stands) * Math.min(RUINS.high, h.wall) * (0.6 + 0.6 * drawn(h.seed, 300 + k)))
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    stampPrism(f, { x: xOf(f, at), y: yOf(f, at), ux: h.ux * cos - h.uy * sin, uy: h.uy * cos + h.ux * sin, hw: RUINS.piece * 0.65, hd: RUINS.thick, floor: h.floor, wall, roof: ROOF.flat, rise: 0, matWall: h.walls, matTop: drawn(h.seed, 400 + k) < 0.45 ? M.moss : M.rubble, owner })
  })
}

/* Posts of the frame, black and of all heights, and one beam on the ground. */
function raiseFrame(f: Field, h: Hut, owner: number): void {
  const edges = edgesOf(h)
  for (let k = 0; k < RUINS.posts; k++) {
    const { a, b } = edges[Math.floor((k / RUINS.posts) * edges.length)]
    const at = placeOf(h, a, b)
    const high = Math.round((h.posts + h.wall + h.rise) * RUINS.post * drawn(h.seed, 500 + k))
    if (high > 2) {
      stampPole(f, { x: xOf(f, at), y: yOf(f, at), floor: h.floor }, high, M.char, owner, 1 + (k & 1), k === 0 ? M.timberDark : M.char)
    }
  }
  const { beam } = RUINS
  const turn = drawn(h.seed, 600) * Math.PI
  const at = offBy(h, Math.cos(turn) * h.r * beam.off, Math.sin(turn) * h.r * beam.off)
  stampPrism(f, { x: xOf(f, at), y: yOf(f, at), ux: Math.cos(turn), uy: Math.sin(turn), hw: beam.half, hd: beam.thick, floor: h.floor, wall: 1, roof: ROOF.flat, rise: 0, matWall: M.char, matTop: M.char, owner })
}

/* A town that fell: its hearth is cold, its walls are open and its ways grow over. */
export function raiseRuin(f: Field, h: Hamlet, nth: number, over: Floor): void {
  const owner = FIRST_OWNER + nth * OWNERS
  h.huts.forEach((hut) => litter(f, hut))
  h.huts.forEach((hut, k) => {
    raiseWalls(f, hut, owner + k)
    raiseFrame(f, hut, owner + k)
  })
  raiseHearth(f, h, owner + h.huts.length)
  raiseKeepsakes(f, h, owner + WELL_OWNER, over, false)
}
