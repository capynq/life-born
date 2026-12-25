import { ERA } from '../../../systems/world/config'
import { CAP, ROOF, stampPole, stampPrism, stampRound, type Field } from '../land/field'
import { M } from '../mats.constants'
import { px, py, roofed, roofOf, unit, upTo, wallOf, type Body } from './body'
import { FACADE } from './facade'

const box = (b: Body, a: number, d: number, hw: number, hd: number) => ({ x: px(b, a, d), y: py(b, a, d), ux: b.ux, uy: b.uy, hw: b.hw * hw, hd: b.hd * hd, roof: ROOF.flat as number, rise: 0, owner: b.owner })

/* Heights spread as a real skyline does: most low, a few far above. */
const reach = (b: Body, low: number, high: number): number => low + (high - low) * (0.45 + 0.55 * unit(b, 21)) * b.heart ** 1.6

/* A works: a long hall under a saw-tooth roof, a yard, and stacks. */
export function works(f: Field, b: Body): void {
  const wall = upTo(b, 5 + unit(b, 1) * 2)
  const teeth = Math.max(2, Math.round(b.hw / 2.6))
  for (let k = 0; k < teeth; k++) {
    const a = ((k + 0.5) / teeth) * 2 - 1
    stampPrism(f, { ...box(b, a, 0, 1 / teeth, 0.96), floor: b.floor, wall, roof: roofed(b) ? ROOF.gableEnd : ROOF.flat, rise: 2.4, matWall: wallOf(b), matTop: k % 2 === 0 ? roofOf(b) : M.slateDark, matGable: M.glassB, pattern: FACADE.works })
  }
  if (roofed(b) && b.era === ERA.industrial && unit(b, 4) > 0.35) {
    stampRound(f, { x: px(b, 0.7, 0.7), y: py(b, 0.7, 0.7), r: 1.3, floor: b.floor, wall: Math.round((13 + unit(b, 3) * 8) * b.lift), cap: CAP.flat, rise: 0, matWall: M.brickB, matTop: M.dark, owner: b.owner })
  }
}

const SLAB_FRONTS = [FACADE.ribbon, FACADE.grid, FACADE.office] as const

export function slab(f: Field, b: Body): void {
  const tall = upTo(b, reach(b, 7, 22))
  stampPrism(f, { ...box(b, 0, 0, 0.94, 0.86), floor: b.floor, wall: tall, matWall: wallOf(b), matTop: roofed(b) ? roofOf(b) : M.scaffold, pattern: SLAB_FRONTS[Math.floor(unit(b, 5) * 3)] })
  if (roofed(b)) {
    stampPrism(f, { ...box(b, 0.3, 0.2, 0.3, 0.36), floor: b.floor + tall, wall: 2, matWall: M.concreteB, matTop: M.flatB })
  }
}

/* A tower: a plinth of shops, then shafts one on another, each drawn in from the one below. */
export function tower(f: Field, b: Body): void {
  const tall = reach(b, 16, 62)
  const mat = unit(b, 6) > 0.4 ? wallOf(b) : M.steelA
  const pattern = unit(b, 7) > 0.35 ? FACADE.curtain : FACADE.ribbon
  stampPrism(f, { ...box(b, 0, 0, 0.96, 0.9), floor: b.floor, wall: 4, matWall: M.concreteB, matTop: M.paving, pattern: FACADE.shop })
  const parts = 1 + Math.floor(unit(b, 8) * 2.6)
  let floor = b.floor + 4
  for (let k = 0; k < parts; k++) {
    const share = 0.66 - k * 0.16
    const wall = upTo(b, (tall - 4) * (parts === 1 ? 1 : k === 0 ? 0.6 : 0.4 / (parts - 1)))
    stampPrism(f, { ...box(b, 0, 0.05, share, share + 0.08), floor, wall, matWall: mat, matTop: k === parts - 1 ? roofOf(b) : M.flatB, pattern })
    floor += wall
  }
  if (roofed(b) && unit(b, 9) > 0.45) {
    stampPole(f, { x: b.x, y: b.y, floor }, 6 + Math.round(unit(b, 10) * 7), M.steelB, b.owner)
  }
}

/* A hill of homes: terrace over terrace, green on every step. */
export function terraces(f: Field, b: Body): void {
  const levels = 2 + Math.floor(unit(b, 1) * 1.6 + b.heart * 3.6)
  const step = 3 + Math.round(unit(b, 2) * 2)
  let floor = b.floor
  for (let k = 0; k < levels; k++) {
    const t = k / levels
    const wall = upTo(b, step * (1 + t * 1.5))
    const drift = (unit(b, 40) - 0.5) * 0.5 * t
    stampPrism(f, { ...box(b, drift, t * 0.36, 1 - t * 0.72, 0.98 - t * 0.62), floor, wall, matWall: wallOf(b), matTop: roofOf(b), pattern: FACADE.ribbon })
    if (roofed(b) && k < levels - 1) {
      for (let q = 0; q < 3; q++) {
        const a = drift + (unit(b, 60 + k * 5 + q) * 2 - 1) * (0.94 - t * 0.72)
        const at = t * 0.36 - (0.92 - t * 0.62)
        stampPole(f, { x: px(b, a, at), y: py(b, a, at), floor: floor + wall }, 2, M.leafB, b.owner, 2, M.leafA)
      }
    }
    floor += wall
  }
}

/* A tower shaped like a sail: one side straight, the other a long curve down to the foot. */
export function sailTower(f: Field, b: Body): void {
  const tall = reach(b, 14, b.era >= 7 ? 84 : 60) * b.lift * Math.min(1, b.rise * 1.1)
  const mat = wallOf(b)
  const flip = unit(b, 11) > 0.5 ? 1 : -1
  const n = Math.max(4, Math.round(b.hw * 1.3))
  stampPrism(f, { ...box(b, 0, 0, 0.98, 0.84), floor: b.floor, wall: 3, matWall: M.concreteA, matTop: M.garden, pattern: FACADE.shop })
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n
    const a = flip * (t * 1.7 - 0.85)
    const h = Math.round(tall * (1 - t) ** 1.7 + 4)
    stampPrism(f, { ...box(b, a, 0.05 + t * 0.1, 0.86 / n + 0.06, 0.52 - Math.abs(t - 0.4) * 0.3), floor: b.floor, wall: h, matWall: k === 0 ? M.steelA : mat, matTop: roofed(b) ? roofOf(b) : M.scaffold, pattern: k === 0 ? FACADE.plain : FACADE.ribbon })
  }
}

export function crystal(f: Field, b: Body): void {
  const shafts = 2 + Math.floor(unit(b, 1) * 3)
  for (let k = 0; k < shafts; k++) {
    const tall = reach(b, 9, b.era >= 7 ? 80 : 52) * (k === 0 ? 1 : 0.3 + unit(b, 31 + k) * 0.45)
    const a = k === 0 ? 0 : unit(b, 41 + k) * 1.4 - 0.7
    const d = k === 0 ? 0.1 : unit(b, 51 + k) * 1.3 - 0.75
    const turn = (unit(b, 61 + k) - 0.5) * 0.9
    const s = (0.52 - k * 0.07) * Math.min(b.hw, b.hd)
    const [ux, uy] = [b.ux * Math.cos(turn) - b.uy * Math.sin(turn), b.uy * Math.cos(turn) + b.ux * Math.sin(turn)]
    stampPrism(f, { x: px(b, a, d), y: py(b, a, d), ux, uy, hw: s, hd: s * 0.9, floor: b.floor, wall: upTo(b, tall), roof: roofed(b) ? ROOF.hip : ROOF.flat, rise: s * 2.4, matWall: wallOf(b), matTop: roofOf(b), pattern: FACADE.crystal, owner: b.owner })
  }
}

/* A slim round tower with gardens in rings up its shaft. */
export function spire(f: Field, b: Body): void {
  const tall = reach(b, 20, b.era >= 7 ? 92 : 70)
  const r = Math.min(b.hw, b.hd)
  const rings = 2 + Math.floor(tall / 26)
  stampRound(f, { x: b.x, y: b.y, r: r * 0.95, floor: b.floor, wall: 4, cap: CAP.flat, rise: 0, matWall: M.concreteA, matTop: M.garden, pattern: FACADE.shop, owner: b.owner })
  let floor = b.floor + 4
  for (let k = 0; k < rings; k++) {
    const wall = upTo(b, tall / rings)
    stampRound(f, { x: b.x, y: b.y, r: r * (0.66 - (0.3 * k) / rings), floor, wall, cap: CAP.flat, rise: 0, matWall: wallOf(b), matTop: M.garden, pattern: FACADE.ribbon, owner: b.owner })
    floor += wall
  }
  if (roofed(b)) {
    stampRound(f, { x: b.x, y: b.y, r: r * 0.36, floor, wall: 0, cap: CAP.cone, rise: r * 2.6, matWall: M.steelA, matTop: M.peopleA, owner: b.owner })
  }
}

/* A clear dome over a garden or a hall. */
export function bubble(f: Field, b: Body): void {
  const r = Math.min(b.hw, b.hd) * (0.8 + unit(b, 1) * 0.2)
  stampRound(f, { x: b.x, y: b.y, r, floor: b.floor, wall: upTo(b, 2 + unit(b, 2) * 5), cap: roofed(b) ? CAP.dome : CAP.flat, rise: r * 1.05, matWall: wallOf(b), matTop: unit(b, 3) > 0.4 ? M.glassC : roofOf(b), pattern: FACADE.ribbon, owner: b.owner })
}

export function needle(f: Field, b: Body): void {
  const tall = upTo(b, reach(b, 30, 100))
  const r = Math.min(b.hw, b.hd)
  stampRound(f, { x: b.x, y: b.y, r: r * 0.36, floor: b.floor, wall: tall, cap: CAP.cone, rise: 10, matWall: wallOf(b), matTop: roofOf(b), pattern: FACADE.ports, owner: b.owner })
  if (roofed(b)) {
    stampRound(f, { x: b.x, y: b.y, r: r * 0.8, floor: b.floor + Math.round(tall * 0.72), wall: 4, cap: CAP.dome, rise: 3, matWall: M.glassC, matTop: M.metalA, pattern: FACADE.ribbon, owner: b.owner })
  }
}

/* A wide roof of cloth on masts over an open court: shade over a market, a garden or a hall. */
export function canopy(f: Field, b: Body): void {
  stampPrism(f, { ...box(b, 0, 0.1, 0.7, 0.62), floor: b.floor, wall: upTo(b, 3), matWall: wallOf(b), matTop: M.garden, pattern: FACADE.arcade })
  if (!roofed(b)) {
    return
  }
  const cloth = roofOf(b)
  const n = Math.max(1, Math.round(b.hw / 6))
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * 2 - 1
    const rise = 5 + unit(b, 80 + k) * 4 + b.heart * 6
    stampPrism(f, { ...box(b, a, 0.1, 0.96 / n, 0.94), floor: b.floor + 5, wall: 0, roof: ROOF.hip, rise, matWall: M.canvasDark, matTop: (k & 1) === 0 ? cloth : M.peopleA })
    stampPole(f, { x: px(b, a, 0.1), y: py(b, a, 0.1), floor: b.floor }, Math.round(9 + rise), M.steelB, b.owner, 1, M.peopleA)
  }
}
