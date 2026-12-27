import { CAP, cellAt, ROOF, stampPole, stampPrism, stampRound, type Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Hut } from '../village'
import { DOOR, FIRST_OWNER, FORGE, FORGE_OWNER, HEARTH, OWNERS, RACK, STACK, SHOD, STONE, WELL_OWNER, WOODPILE } from '../village.constants'
import { onPlot } from './plot'
import { raiseForge, raiseKeepsakes } from './keepsakes'
import { apart, cellOf, offBy, xOf, yOf, type Floor } from './lie'

const NO_CROWN = new Set<number>([M.adobeA, M.adobeB, M.plasterB])

function raiseHut(f: Field, h: Hut, owner: number): void {
  const x = xOf(f, h)
  const y = yOf(f, h)
  if (h.hd === 0) {
    stampRound(f, { x, y, r: h.hw, floor: h.floor, wall: h.wall, cap: NO_CROWN.has(h.roof) ? CAP.dome : CAP.cone, rise: h.rise, matWall: h.walls, matTop: h.roof, owner })
    return
  }
  const { ux, uy } = h
  if (h.posts > 0) {
    stampPrism(f, { x, y, ux, uy, hw: h.hw + 2, hd: h.hd + 3, floor: h.floor, wall: h.posts, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: M.timber, owner })
  }
  stampPrism(f, { x, y, ux, uy, hw: h.hw, hd: h.hd, floor: h.floor + h.posts, wall: h.wall, roof: h.rise === 0 ? ROOF.flat : ROOF.gable, rise: h.rise, matWall: h.walls, matTop: h.roof, matGable: h.walls, owner })
}

/* The fire's stones and the logs they sit on. */
export function raiseHearth(f: Field, { hearth, floor, seed }: Hamlet, owner: number): void {
  const x = xOf(f, hearth)
  const y = yOf(f, hearth)
  for (let k = 0; k < HEARTH.stones; k++) {
    const a = (k / HEARTH.stones) * Math.PI * 2
    stampRound(f, { x: x + Math.cos(a) * HEARTH.r, y: y + Math.sin(a) * HEARTH.r, r: 1.5, floor, wall: 1, cap: CAP.dome, rise: 1, matWall: M.rockC, matTop: (hash32(seed, k) & 1) === 0 ? M.rockA : M.rockB, owner })
  }
  for (let j = -3; j <= 3; j++) {
    for (let i = -4; i <= 4; i++) {
      const c = cellAt(f, x + i, y + j / FORE)
      if (c >= 0 && Math.hypot(i, j / FORE) < HEARTH.r - 0.6) {
        f.matTop[c] = Math.hypot(i, j) < 2.4 ? M.char : M.ash
      }
    }
  }
  for (const { col, row, turn } of logsOf(hearth, seed)) {
    stampPrism(f, { x: xOf(f, { col, row }), y: yOf(f, { col, row }), ux: Math.cos(turn), uy: Math.sin(turn), hw: 5, hd: 1.3, floor, wall: 2, roof: ROOF.flat, rise: 0, matWall: M.timberDark, matTop: M.trunk, owner: owner + 1 })
  }
}

/* Its broad side looks at whoever comes. */
function raiseStone(f: Field, { stone }: Hamlet, owner: number, over: Floor): void {
  if (stone !== null) {
    const x = xOf(f, stone)
    const y = yOf(f, stone)
    stampPrism(f, { x, y, ux: 1, uy: 0, hw: STONE.half, hd: STONE.deep, floor: over(stone), wall: STONE.high, roof: ROOF.gable, rise: STONE.rise, matWall: M.rockA, matTop: M.rockB, matGable: M.rockA, owner })
  }
}

/* Where logs lie about a fire, and which way. */
export function logsOf(hearth: Cell, seed: number): (Cell & { turn: number })[] {
  return Array.from({ length: HEARTH.logs }, (_, k) => {
    const a = -0.5 + k * 2.2 + (hash32(seed, k + 40) / 4294967296) * 0.9
    return { ...offBy(hearth, Math.cos(a) * HEARTH.log, Math.sin(a) * HEARTH.log), turn: a + Math.PI / 2 }
  })
}

/* Firewood against a wall, cloth in their colours to dry, and a stack by the field. */
function raiseThings(f: Field, h: Hamlet, owner: number): void {
  h.huts.forEach((hut, k) => {
    const g = hash32(hut.seed, 77)
    const side = (g & 1) === 0 ? 1 : -1
    const at = offBy(hut, hut.ux * side * (hut.hw + WOODPILE.off), hut.uy * side * (hut.hw + WOODPILE.off))
    const c = cellOf(f, at.col, at.row)
    if (c < 0 || f.owner[c] !== 0) {
      return
    }
    const foot = { x: xOf(f, at), y: yOf(f, at), floor: f.ground[c] }
    if (g % 3 === 0) {
      stampPrism(f, { ...foot, ux: hut.uy, uy: hut.ux, hw: WOODPILE.hw, hd: WOODPILE.hd, wall: WOODPILE.wall, roof: ROOF.flat, rise: 0, matWall: M.trunk, matTop: M.timber, owner: owner + k * 2 })
    } else if (g % 3 === 1) {
      const cloth = [M.peopleA, M.peopleC, M.hide, M.peopleB][(g >>> 6) & 3]
      stampPrism(f, { ...foot, ux: 1, uy: 0, hw: RACK.half, hd: 0.7, floor: foot.floor, wall: RACK.high, roof: ROOF.flat, rise: 0, matWall: cloth, matTop: M.timber, owner: owner + k * 2 })
      stampPole(f, { ...foot, x: foot.x - RACK.half - 1 }, RACK.high + 2, M.timberDark, owner + k * 2 + 1)
      stampPole(f, { ...foot, x: foot.x + RACK.half + 1 }, RACK.high + 2, M.timberDark, owner + k * 2 + 1)
    }
  })
  h.plots.forEach((p, k) => {
    const g = hash32(p.seed, 5)
    const at = onPlot(p, p.long * 0.7 * ((g & 1) === 0 ? 1 : -1), p.wide + STACK.off)
    const c = cellAt(f, xOf(f, at), yOf(f, at))
    if ((g & 6) !== 0 && c >= 0 && f.owner[c] === 0) {
      stampRound(f, { x: xOf(f, at), y: yOf(f, at), r: STACK.r, floor: f.ground[c], wall: 2, cap: CAP.dome, rise: STACK.rise, matWall: M.thatchDark, matTop: M.cropC, owner: owner + 40 + k })
    }
  })
}

/* Whose house an owner of the field is. */
export const hutsBy = (hamlets: readonly Hamlet[]): Map<number, { h: Hamlet; hut: Hut }> => new Map(hamlets.flatMap((h, nth) => h.huts.map((hut, k) => [FIRST_OWNER + nth * OWNERS + k, { h, hut }] as const)))

export function raiseHamlet(f: Field, h: Hamlet, nth: number, over: Floor): void {
  const owner = FIRST_OWNER + nth * OWNERS
  h.huts.forEach((hut, k) => raiseHut(f, hut, owner + k))
  raiseHearth(f, h, owner + 14)
  raiseStone(f, h, owner + STONE.owner, over)
  raiseThings(f, h, owner + 16)
  raiseKeepsakes(f, h, owner + WELL_OWNER, over)
  raiseForge(f, h, owner + FORGE_OWNER, over)
}

/* The houses whose door has his iron on it: those nearest to the fire that show their front. */
const shodBy = (h: Hamlet): Set<Hut> => new Set(h.huts.filter((k) => k.way.y >= DOOR.seen).sort((a, b) => apart(a, h.hearth) - apart(b, h.hearth)).slice(0, h.keepsakes?.iron ?? 0))

/* A leaf of iron with bands across it, the way in dark beside it. */
const leafOf = (e: number, k: number): number => (e > SHOD.to && e < DOOR.half && k < DOOR.high - 1 ? M.dark : SHOD.bands.some((b) => b === k) ? SHOD.band : SHOD.leaf)

/* The mouth of the workshop: dark, with its fire at the back. */
function openForge(f: Field, { keepsakes }: Hamlet, cell: Int32Array, put: (o: number, mat: number) => void): void {
  const forge = keepsakes?.forge ?? null
  if (forge === null) {
    return
  }
  const { mouth: { half, high, off } } = FORGE
  const c = cellOf(f, forge.col, forge.row)
  const foot = Math.round(forge.row + FORGE.hd * FORE) - Math.round(f.ground[c])
  for (let i = -half; i <= half; i++) {
    for (let k = 0; k < high; k++) {
      const o = (foot - k) * f.w + Math.round(forge.col) + off + i
      if (o >= 0 && o < cell.length && f.owner[cell[o]] === f.owner[c]) {
        put(o, Math.abs(i) === half || k === high - 1 ? M.timberDark : k < 2 && Math.abs(i) < 2 ? M.char : M.dark)
      }
    }
  }
}

/* The dark of a way in, on the picture itself: the house's front is one piece to the field. `put` lays a material on a cell of it. */
export function openDoors(f: Field, h: Hamlet, cell: Int32Array, put: (o: number, mat: number) => void): void {
  openForge(f, h, cell, put)
  const shod = shodBy(h)
  for (const hut of h.huts) {
    if (hut.way.y < DOOR.seen) {
      continue
    }
    const owner = f.owner[cellOf(f, hut.col, hut.row)]
    for (let e = -DOOR.half; e <= DOOR.half; e++) {
      const col = Math.round(hut.door.col + hut.ux * e)
      const foot = Math.round(hut.door.row + hut.uy * e * FORE) - hut.floor - hut.posts
      for (let k = -1; k < DOOR.high; k++) {
        const o = (foot - k) * f.w + col
        if (o >= 0 && o < cell.length && f.owner[cell[o]] === owner) {
          put(o, shod.has(hut) ? leafOf(e, k) : Math.abs(e) === DOOR.half || k === DOOR.high - 1 ? M.timberDark : M.dark)
        }
      }
    }
  }
}
