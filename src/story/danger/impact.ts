import { hash, TAU } from '../base/math'
import type { Answerers } from '../force/answerers'
import type { By } from '../force/force'
import type { Bench } from '../hands/bench'
import { FORE } from '../land/ground/ground.constants'
import type { Cell } from '../land/here'
import { DOWN, FIRE_INK, STEAM } from './danger.constants'

/* Chips that fly off as a push strikes it: away from him, and glowing. */
export function chips({ puffs }: Bench, at: Cell & { z: number }, dir: { x: number; y: number }, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = Math.atan2(dir.y, dir.x) + (hash(k, 311) - 0.5) * 2.2
    const v = 50 + 110 * hash(k, 312)
    puffs.add({ x: at.col, y: at.row, z: at.z, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: 10 + 60 * hash(k, 313), life: 0.6 + 0.5 * hash(k, 314), r: 0.9, grow: 0, c: FIRE_INK[k % 3], a: 1, fall: 120 })
  }
}

/* What it does where it comes down, to all that answers: the doing of him who sent it there, or of nobody. False: it fell into water. */
export function strike(bench: Bench, answerers: Answerers, at: Cell, by: By): boolean {
  const dry = bench.here.wet(at.col, at.row) === 0
  if (dry) {
    crash(bench, at)
    answerers.send({ force: 'heat', at, dir: { x: 0, y: 0 }, reach: DOWN.heat, strength: DOWN.burns, by })
  } else {
    splash(bench, at)
  }
  answerers.send({ force: 'push', at, dir: { x: 0, y: 0 }, reach: DOWN.reach, strength: DOWN.push, by })
  return dry
}

/* It comes down on land: a ring of dust, clods that fly up, and glowing pieces. */
function crash({ puffs }: Bench, at: Cell): void {
  for (let k = 0; k < 60; k++) {
    const a = (k / 60) * TAU
    const v = 70 + 110 * hash(k, 321)
    puffs.add({ x: at.col + Math.cos(a) * 9, y: at.row + Math.sin(a) * 7, z: 1, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: 6 + 14 * hash(k, 322), life: 0.9 + 0.9 * hash(k, 323), r: 3, grow: 11, c: puffs.dust, a: 0.6 })
  }
  for (let k = 0; k < 36; k++) {
    const a = hash(k, 331) * TAU
    const v = 20 + 60 * hash(k, 332)
    puffs.add({ x: at.col, y: at.row, z: 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: 70 + 110 * hash(k, 333), life: 2.6, r: k % 3 === 0 ? 2 : 1.1, grow: 0, c: k % 2 === 0 ? FIRE_INK[1 + (k % 3)] : [70, 48, 50], a: 1, fall: 150 })
  }
}

/* In water: a white column, drops all about and steam that stays a while. */
function splash({ puffs, tracks }: Bench, at: Cell): void {
  for (let k = 0; k < 60; k++) {
    const a = hash(k, 341) * TAU
    const v = 14 + 60 * hash(k, 342)
    puffs.add({ x: at.col, y: at.row, z: 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v * FORE, vz: 60 + 130 * hash(k, 343), life: 2, r: k % 3 === 0 ? 2.2 : 1.1, grow: 0, c: STEAM, a: 0.9, fall: 140 })
  }
  for (let k = 0; k < 44; k++) {
    const a = hash(k, 351) * TAU
    puffs.add({ x: at.col + Math.cos(a) * 10 * hash(k, 352), y: at.row + Math.sin(a) * 6, z: 2, vx: Math.cos(a) * 12, vy: Math.sin(a) * 6, vz: 18 + 44 * hash(k, 353), life: 1.6 + 2.2 * hash(k, 354), r: 4, grow: 10, c: STEAM, a: 0.6 })
  }
  tracks.ring(at.col, at.row)
}
