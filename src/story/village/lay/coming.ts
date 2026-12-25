import { hash } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Hut } from '../village'
import { COMES, FELLED } from '../village.constants'
import { clearOf } from './hamlet'
import { apart } from './lie'

/* How near a place is to the straight way between two others, and how far along it, 0 to 1. */
function byWay(at: Cell, from: Cell, to: Cell): { off: number; along: number } {
  const x = to.col - from.col
  const y = (to.row - from.row) / FORE
  const along = Math.max(0, Math.min(1, ((at.col - from.col) * x + ((at.row - from.row) / FORE) * y) / (x * x + y * y || 1)))
  return { along, off: apart(at, { col: from.col + (to.col - from.col) * along, row: from.row + (to.row - from.row) * along }) }
}

/* When a house of a village comes, in shares of its whole coming: the nearest to the fire first. */
export function hutComes({ huts, hearth }: Hamlet, hut: Hut): number {
  const far = apart(hut, hearth)
  const before = huts.filter((k) => apart(k, hearth) < far).length
  return COMES.huts.from + (COMES.huts.to - COMES.huts.from) * (before / Math.max(1, huts.length - 1))
}

/* Whether it is there up to its roof when so much of the village has come. */
export const hasRoof = (h: Hamlet, hut: Hut, grown: number): boolean => grown >= 1 || hutComes(h, hut) + COMES.builds < grown

/* When a cell of a house is there: it grows from its floor to its roof. `up` is how far above its foot one sees it, in cells of the picture. */
export const wallComes = (comes: number, hut: Hut, up: number): number => comes + COMES.builds * Math.max(0, Math.min(1, up / (hut.posts + hut.wall + hut.rise + hut.r)))

/* When a tree that stands in their way has fallen: the nearest first. */
export const fallComes = ({ hearth, reach }: Hamlet, at: Cell, chance: number): number => COMES.falls.from + COMES.falls.wide * Math.min(1, apart(at, hearth) / (reach + FELLED.out)) + COMES.falls.chance * chance

/* When the ground of a place has become what the village makes of it: worn about the fire, then the way to the water, the ways of the houses with each of them, the tilled land last, furrow by furrow. */
export function groundComes(h: Hamlet, at: Cell): number {
  const { hearth, water, plots, huts } = h
  if (apart(at, hearth) < COMES.worn.r) {
    return COMES.worn.at * (apart(at, hearth) / COMES.worn.r)
  }
  const field = plots.findIndex((p) => !clearOf(p, at, 1))
  if (field >= 0) {
    const p = plots[field]
    const along = (((at.col - p.col) * Math.cos(p.turn) + ((at.row - p.row) / FORE) * Math.sin(p.turn)) / p.long + 1) / 2
    const across = ((at.row - p.row) / FORE) * Math.cos(p.turn) - (at.col - p.col) * Math.sin(p.turn)
    const strip = Math.floor(across / p.strip + 64)
    return COMES.fields.from + COMES.fields.wide * (field / plots.length) + COMES.fields.each * (0.6 * hash(strip, p.seed) + 0.4 * Math.max(0, Math.min(1, along)))
  }
  const down = water === null ? null : byWay(at, hearth, water)
  if (down !== null && down.off < COMES.beside) {
    return COMES.path.from + COMES.path.wide * down.along
  }
  let first = Infinity
  for (const hut of huts) {
    const near = apart(at, hut) < hut.r + COMES.beside || byWay(at, hut.door, hearth).off < COMES.beside
    first = near ? Math.min(first, hutComes(h, hut)) : first
  }
  if (first < Infinity) {
    return first
  }
  return plots.some((p) => byWay(at, hearth, p).off < COMES.beside) ? COMES.fields.from : fallComes(h, at, 0)
}
