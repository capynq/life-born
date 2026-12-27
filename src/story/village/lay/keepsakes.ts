import { CAP, cellAt, ROOF, stampPole, stampPrism, stampRound, type Field } from '../../../render/closer/land/field'
import { M } from '../../../render/closer/mats.constants'
import { hash } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { overForge, overWell } from '../homes'
import { countOf, type Kin, type Role } from '../roles/role'
import type { Hamlet, Keepsakes, Plot, Well } from '../village'
import { BED, FORGE, HEARTH, KEEPSAKES, STAND, STONE, WELL } from '../village.constants'
import { clearOf, onPlot } from './plot'
import { apart, cellOf, isEven, offBy, xOf, yOf, type Floor, type Lie } from './lie'

const steps = (n: number, { most }: { most: number }): number => Math.min(n, most) - 1
const wellOf = (at: Cell, k: number): Well => ({ col: at.col, row: at.row, r: WELL.r + k * WELL.more })
const sizeOf = (k: number): Pick<Plot, 'long' | 'wide'> => ({ long: BED.long + k * BED.more, wide: BED.wide + (k * BED.more) / 2 })

/* What of it needs its place for itself. */
export const onKeepsakes = (k: Keepsakes | undefined, at: Cell, r: number): boolean => k !== undefined && (overWell(k, at, r) || overForge(k, at, r) || (k.garden !== null && !clearOf(k.garden, at, r)))

/* Whether a field lies beside them and not over them. */
export const offField = (k: Keepsakes | undefined, p: Plot): boolean => k === undefined || ((k.well === null || clearOf(p, k.well, k.well.r + KEEPSAKES.plot)) && (k.garden === null || clearOf(p, k.garden, k.garden.long + KEEPSAKES.plot)) && (k.forge === null || clearOf(p, k.forge, FORGE.r + KEEPSAKES.plot)))

/* Whether they have room in a village as it stands. It asks no less than what houses, fields and the stone ask of them: so all of those stand where they do when the same land is made anew with these in it. */
function fits({ huts, plots, stone, hearth }: Hamlet, k: Keepsakes): boolean {
  return huts.every((h) => !onKeepsakes(k, h, h.r / STAND.least + KEEPSAKES.hut) && !onKeepsakes(k, h.out, STONE.clear)) && plots.every((p) => offField(k, p)) && (stone === null || !onKeepsakes(k, stone, STONE.r)) && (k.well === null || k.garden === null || clearOf(k.garden, k.well, k.well.r + KEEPSAKES.apart)) && (k.forge === null || (!overWell(k, k.forge, FORGE.r + KEEPSAKES.apart) && (k.garden === null || clearOf(k.garden, k.forge, FORGE.r + KEEPSAKES.apart)) && apart(k.forge, hearth) > FORGE.r + HEARTH.worn))
}

/* The sizes each can come to, the largest first: its place is where it can one day grow the most. */
const WELL_SIZES = Array.from({ length: WELL.most }, (_, k) => WELL.most - 1 - k)
const BED_SIZES = Array.from({ length: BED.most }, (_, k) => BED.most - 1 - k)

const isGood = (lie: Lie, at: Cell, rooms: readonly number[]): boolean => rooms.some((r) => isEven(lie, at, r, KEEPSAKES.even))

/* What a village has kept, if its ground is still dry and level; what the water took is made anew elsewhere. */
export function stillGood(lie: Lie, kept: Keepsakes | undefined): Keepsakes | undefined {
  return kept === undefined ? undefined : { ...kept, well: kept.well !== null && isGood(lie, kept.well, WELL_SIZES.map((k) => WELL.r + k * WELL.more)) ? kept.well : null, garden: kept.garden !== null && isGood(lie, kept.garden, BED_SIZES.map((k) => sizeOf(k).long)) ? kept.garden : null, forge: kept.forge !== null && isGood(lie, kept.forge, [FORGE.r]) ? kept.forge : null }
}

/* Rings about the fire, the nearest first, from the side that is seen: the first place that is free and even. */
function roomBy(lie: Lie, hearth: Cell, { from, to, turn }: { from: number; to: number; turn: number }, r: number, free: (at: Cell) => boolean): Cell | null {
  for (let far = from; far <= to; far += 5) {
    for (let k = 0; k < STONE.ways; k++) {
      const a = turn + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * ((Math.PI * 2) / STONE.ways)
      const on = offBy(hearth, Math.cos(a) * far, Math.sin(a) * far)
      const at = { col: Math.round(on.col), row: Math.round(on.row) }
      if (free(at) && isEven(lie, at, r, KEEPSAKES.even)) {
        return at
      }
    }
  }
  return null
}

function placeOf(sizes: readonly number[], room: (k: number) => Cell | null): Cell | null {
  for (const k of sizes) {
    const at = room(k)
    if (at !== null) {
      return at
    }
  }
  return null
}

/* As large as so many gifts make it, if there is room for that; never smaller than it was. */
function grown<T>(of: (k: number) => T, most: number, had: number, free: (k: T) => boolean): T {
  for (let k = most; k > had; k--) {
    if (free(of(k))) {
      return of(k)
    }
  }
  return of(Math.max(0, had))
}

function wellIn(lie: Lie, h: Hamlet, water: number, stood: Cell | null): Well | null {
  const old = h.keepsakes?.well ?? null
  const { garden = null, forge = null } = h.keepsakes ?? {}
  const free = (well: Well): boolean => (stood === null || apart(well, stood) > WELL.berth + well.r) && fits(h, { well, garden, forge, iron: 0 })
  const at = water === 0 ? null : (old ?? placeOf(WELL_SIZES, (k) => roomBy(lie, h.hearth, WELL, WELL.r + k * WELL.more, (c) => free(wellOf(c, k)))))
  return at === null ? null : grown((k) => wellOf(at, k), steps(water, WELL), old === null ? -1 : Math.round((old.r - WELL.r) / WELL.more), free)
}

function gardenIn(lie: Lie, h: Hamlet, green: number, well: Well | null, stood: Cell | null, by: Cell): Plot | null {
  const old = h.keepsakes?.garden ?? null
  const forge = h.keepsakes?.forge ?? null
  const turn = old?.turn ?? (hash(h.seed, 31) - 0.5) * 0.7
  const bed = (at: Cell, k: number): Plot => ({ col: at.col, row: at.row, ...sizeOf(k), turn, strip: BED.strip, seed: h.seed })
  const free = (garden: Plot): boolean => (stood === null || apart(garden, stood) > WELL.berth + garden.long) && fits(h, { well, garden, forge, iron: 0 })
  const at = green === 0 ? null : (old ?? placeOf(BED_SIZES, (k) => roomBy(lie, by, BED, sizeOf(k).long, (c) => free(bed(c, k)))))
  return at === null ? null : grown((k) => bed(at, k), steps(green, BED), old === null ? -1 : Math.round((old.long - BED.long) / BED.more), free)
}

/* The workshop stands by the smith's own house, open toward the viewer. */
function forgeIn(lie: Lie, h: Hamlet, { well, garden }: Pick<Keepsakes, 'well' | 'garden'>, stood: Cell | null, by: Cell): Cell | null {
  const free = (forge: Cell): boolean => (stood === null || apart(forge, stood) > WELL.berth + FORGE.r) && fits(h, { well, garden, forge, iron: 0 })
  return h.keepsakes?.forge ?? roomBy(lie, by, FORGE, FORGE.r, free)
}

/* Before the door of the first of them who is that. */
function doorOf({ huts, hearth }: Hamlet, kin: Kin, role: Role): Cell {
  const first = Object.keys(kin).filter((id) => kin[id] === role).map(Number).sort((a, b) => a - b).at(0)
  return first === undefined || huts.length === 0 ? hearth : huts[first % huts.length].out
}

/* Where those whom he gave something long ago have their work: the well of who carries water, the garden, the workshop, and the smiths' iron on doors and hoes. What stands there already stays where it is; `stood` is her place, and stays free. */
export function withKeepsakes(lie: Lie, h: Hamlet, kin: Kin | undefined, stood: Cell | null): Hamlet {
  if (kin === undefined) {
    return h
  }
  const iron = countOf(kin, 'smith')
  const well = wellIn(lie, h, countOf(kin, 'carrier'), stood)
  const garden = gardenIn(lie, h, countOf(kin, 'gardener'), well, stood, doorOf(h, kin, 'gardener'))
  const forge = iron === 0 ? null : forgeIn(lie, h, { well, garden }, stood, doorOf(h, kin, 'smith'))
  return { ...h, keepsakes: { well, garden, forge, iron } }
}

/* Stone walls under a low roof and a flue beside it. */
export function raiseForge(f: Field, { keepsakes }: Hamlet, owner: number, over: Floor): void {
  const forge = keepsakes?.forge ?? null
  if (forge !== null) {
    const [x, y] = [xOf(f, forge), yOf(f, forge)]
    const floor = over(forge)
    stampPrism(f, { x, y, ux: 1, uy: 0, hw: FORGE.hw, hd: FORGE.hd, floor, wall: FORGE.wall, roof: ROOF.gable, rise: FORGE.rise, matWall: M.stoneB, matTop: M.shingle, matGable: M.stoneB, owner })
    stampRound(f, { x: x + FORGE.flue.off, y: y - 1, r: FORGE.flue.r, floor, wall: FORGE.wall + FORGE.flue.over, cap: CAP.flat, rise: 0, matWall: M.stoneA, matTop: M.char, owner: owner + 1 })
  }
}

/* Rows of flowers in the colour of their cloth and of green things, the bed worked dark between them. */
export function plantGarden(f: Field, wet: Uint8Array, { keepsakes }: Hamlet, left: number): void {
  const garden = keepsakes?.garden ?? null
  if (garden === null) {
    return
  }
  const { long, wide, seed } = garden
  for (let b = -wide; b <= wide; b += 0.5) {
    for (let a = -long; a <= long; a += 0.5) {
      const at = onPlot(garden, a, b)
      const c = cellOf(f, at.col, at.row)
      if (c >= 0 && wet[c] === 0 && f.owner[c] === 0) {
        const [col, row] = [Math.round(at.col) - Math.round(garden.col), Math.round(at.row) - Math.round(garden.row)]
        const rim = Math.abs(a) > long - 1.2 || Math.abs(b) > wide - 1.2
        const n = hash(col + seed % 97, row)
        const line = Math.floor((b + wide) / BED.strip)
        f.matTop[c] = n > left ? M.meadow : rim ? M.hedge : (b + wide) % BED.strip < 1.4 ? M.furrow : n < BED.blooms ? BED.flowers[line % BED.flowers.length] : BED.leaves[line % BED.leaves.length]
      }
    }
  }
}

/* A ring of stones with water in it, and low stakes about the garden. Of a village that fell the well is still there. */
export function raiseKeepsakes(f: Field, { keepsakes, seed }: Hamlet, owner: number, over: Floor, lives = true): void {
  if (keepsakes?.well != null) {
    const { r, ...at } = keepsakes.well
    const [x, y] = [xOf(f, at), yOf(f, at)]
    const floor = over(at)
    stampRound(f, { x, y, r, floor, wall: WELL.wall, cap: CAP.flat, rise: 0, matWall: M.stoneB, matTop: lives ? M.stoneA : M.moss, owner })
    for (let j = -Math.ceil(r); j <= r; j++) {
      for (let i = -Math.ceil(r); i <= r; i++) {
        const c = cellAt(f, x + i, y + j / FORE)
        if (c >= 0 && f.owner[c] === owner) {
          const off = Math.hypot(i, j / FORE)
          f.matTop[c] = off < r - WELL.rim ? (j < -r * 0.2 ? M.deep : M.shallow) : hash(i + 40, j + (seed & 31)) < 0.3 ? M.stoneB : f.matTop[c]
        }
      }
    }
  }
  if (keepsakes?.garden != null && lives) {
    const { long, wide } = keepsakes.garden
    const round = [...stakes(long, (a) => [a, -wide - 1]), ...stakes(long, (a) => [a, wide + 1]), ...stakes(wide, (b) => [-long - 1, b]), ...stakes(wide, (b) => [long + 1, b])]
    for (const [a, b] of round) {
      const at = onPlot(keepsakes.garden, a, b)
      const c = cellOf(f, at.col, at.row)
      if (c >= 0 && f.owner[c] === 0) {
        stampPole(f, { x: xOf(f, at), y: yOf(f, at), floor: f.ground[c] }, BED.stake, M.timber, owner + 1)
      }
    }
  }
}

const stakes = (half: number, place: (k: number) => [number, number]): [number, number][] => Array.from({ length: Math.ceil((half * 2) / BED.apart) + 1 }, (_, k) => place(Math.min(half, -half + k * BED.apart)))
