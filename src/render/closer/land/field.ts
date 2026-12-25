import type { CloserFrame } from '../frame'
import { N_UP, roofLeaning, wallFacing } from '../light/normals'
import { M } from '../mats.constants'
import type { Foot } from '../types'

/* The ground seen from above and aslant: a row of the picture is a row of ground, FORE times as deep as it is wide, and heights go straight up in picture pixels. */
export const FORE = 0.75
/* Rows of ground kept past the lower edge of the picture, for what stands there and reaches into it. */
export const FRONT_ROWS = 28
/* How a wall is patterned (build/facade.ts). */
export const PLAIN = 0

/* Everything that stands on the ground as one height field: how high each cell is, what its top and its front are made of and which way they look. A house, a tree and a cliff are all steps in it, so one pass draws them and one pass casts their shadows. */
export interface Field {
  frame: CloserFrame
  w: number
  h: number
  /* Height of the cell, of the bare ground under it, of the floor its storeys count from, and the height above which its front is roof. */
  top: Int16Array
  ground: Int16Array
  base: Int16Array
  eave: Int16Array
  matTop: Uint8Array
  matWall: Uint8Array
  facing: Uint8Array
  wallTo: Uint8Array
  pattern: Uint8Array
  /* Steps along the front, for windows and beams. */
  along: Uint8Array
  /* The thing a cell belongs to (0 the bare land), so an edge between two things is told from a step in one. */
  owner: Uint16Array
  /* The part being painted: whatever is raised or laid outside it is left out, so one house can change without the town. */
  clip: Clip
}

/* Cells from i0 and j0 up to, not at, i1 and j1. */
export interface Clip {
  i0: number
  i1: number
  j0: number
  j1: number
}

export function makeField(frame: CloserFrame): Field {
  const w = frame.w
  const h = frame.h + FRONT_ROWS
  const n = w * h
  return {
    frame, w, h,
    top: new Int16Array(n), ground: new Int16Array(n), base: new Int16Array(n), eave: new Int16Array(n),
    matTop: new Uint8Array(n), matWall: new Uint8Array(n), facing: new Uint8Array(n), wallTo: new Uint8Array(n), pattern: new Uint8Array(n), along: new Uint8Array(n),
    owner: new Uint16Array(n),
    clip: { i0: 0, i1: w, j0: 0, j1: h },
  }
}

const PARTS = ['top', 'ground', 'base', 'eave', 'matTop', 'matWall', 'facing', 'wallTo', 'pattern', 'along', 'owner'] as const

/* Lays one field over another inside the other's clip. */
export function copyField(from: Field, to: Field): void {
  const { i0, i1, j0, j1 } = to.clip
  const { w, h } = to
  for (const part of PARTS) {
    if (i0 === 0 && i1 === w && j0 === 0 && j1 === h) {
      to[part].set(from[part] as never)
      continue
    }
    for (let j = j0; j < j1; j++) {
      to[part].set(from[part].subarray(j * w + i0, j * w + i1) as never, j * w + i0)
    }
  }
}

export function clipTo(f: Field, clip: Clip | null): void {
  f.clip.i0 = Math.max(0, clip?.i0 ?? 0)
  f.clip.i1 = Math.min(f.w, clip?.i1 ?? f.w)
  f.clip.j0 = Math.max(0, clip?.j0 ?? 0)
  f.clip.j1 = Math.min(f.h, clip?.j1 ?? f.h)
}

/* Whether something within `r` units of a point can lie in the part being painted. */
export function touches(f: Field, x: number, y: number, r: number): boolean {
  const { clip, frame } = f
  const i = x + frame.ox
  const j = y * FORE + frame.oy
  return i + r + 1 >= clip.i0 && i - r - 1 < clip.i1 && j + r * FORE + 1 >= clip.j0 && j - r * FORE - 1 < clip.j1
}

/* The cells of a round of ground that lie in the part being painted, left in `box`. */
export const box: Clip = { i0: 0, i1: 0, j0: 0, j1: 0 }

export function boxOf(f: Field, x: number, y: number, rx: number, ry: number): Clip {
  const { clip, frame } = f
  box.i0 = Math.max(clip.i0, Math.ceil(x - rx + frame.ox))
  box.i1 = Math.min(clip.i1, Math.floor(x + rx + frame.ox) + 1)
  box.j0 = Math.max(clip.j0, Math.ceil((y - ry) * FORE + frame.oy))
  box.j1 = Math.min(clip.j1, Math.floor((y + ry) * FORE + frame.oy) + 1)
  return box
}

/* The cell at a point of the core, or -1 outside the field. `x` and `y` are ground units: y runs 1 / FORE units a row. */
export function cellAt(f: Field, x: number, y: number): number {
  const i = Math.round(x) + f.frame.ox
  const j = Math.round(y * FORE) + f.frame.oy
  return i < 0 || j < 0 || i >= f.w || j >= f.h ? -1 : j * f.w + i
}

export const ROOF = { flat: 0, gable: 1, gableEnd: 2, hip: 3, shed: 4, vault: 5, saddle: 6, steps: 7 } as const

/* A body with straight sides: its middle, the way its front runs (a unit vector), half its front and half its depth, how high its walls stand over `floor`, and its roof. */
export interface Prism {
  x: number
  y: number
  ux: number
  uy: number
  hw: number
  hd: number
  floor: number
  wall: number
  roof: number
  rise: number
  matWall: number
  matTop: number
  matGable?: number
  pattern?: number
  owner: number
}

const FULL_TURN = 65535

/* Height over the eaves at a point of the plan, with the way the roof leans there in the prism's own axes (la along the front, lb into the depth). */
const lean = { up: 0, la: 0, lb: 0 }

function roofAt(p: Prism, a: number, b: number): void {
  const ka = Math.abs(a) / p.hw
  const kb = Math.abs(b) / p.hd
  lean.la = 0
  lean.lb = 0
  switch (p.roof) {
    case ROOF.gable:
      lean.up = p.rise * (1 - kb)
      lean.lb = b >= 0 ? 1 : -1
      return
    case ROOF.gableEnd:
      lean.up = p.rise * (1 - ka)
      lean.la = a >= 0 ? 1 : -1
      return
    case ROOF.hip: {
      const da = p.hw - Math.abs(a)
      const db = p.hd - Math.abs(b)
      const reach = Math.min(p.hw, p.hd)
      lean.up = p.rise * Math.min(1, Math.min(da, db) / reach)
      if (da < db) {
        lean.la = a >= 0 ? 1 : -1
      } else {
        lean.lb = b >= 0 ? 1 : -1
      }
      return
    }
    case ROOF.shed:
      lean.up = p.rise * (0.5 - (0.5 * b) / p.hd)
      lean.lb = 1
      return
    case ROOF.vault:
      lean.up = p.rise * Math.sqrt(Math.max(0, 1 - kb * kb))
      lean.lb = kb > 0.35 ? Math.sign(b) : 0
      return
    case ROOF.saddle:
      lean.up = p.rise * (0.25 + 0.75 * ka * ka) * (1 - kb * 0.8)
      lean.lb = b >= 0 ? 1 : -1
      return
    case ROOF.steps:
      lean.up = p.rise * Math.max(0, Math.ceil((1 - Math.max(ka, kb)) * 3 - 0.01) - 1) / 2
      return
    default:
      lean.up = 0
  }
}

/* Which side of the prism a line going toward the viewer leaves it by: 1 the front or back, 2 an end; the outward way of that side and the steps along it are left in `exit`. */
const exit = { side: 0, x: 0, y: 0, along: 0 }

function leave(p: Prism, a: number, b: number): void {
  const da = p.uy
  const db = p.ux
  const ta = da === 0 ? Infinity : (Math.sign(da) * p.hw - a) / da
  const tb = db === 0 ? Infinity : (Math.sign(db) * p.hd - b) / db
  if (tb <= ta) {
    const s = Math.sign(db)
    exit.side = 1
    exit.x = -p.uy * s
    exit.y = p.ux * s
    exit.along = a + tb * da + p.hw
  } else {
    const s = Math.sign(da)
    exit.side = 2
    exit.x = p.ux * s
    exit.y = p.uy * s
    exit.along = b + ta * db + p.hd
  }
}

/* Raises a prism out of the field. Where something higher already stands, that stays. */
export function stampPrism(f: Field, p: Prism): void {
  const { ox, oy } = f.frame
  const ex = Math.abs(p.ux) * p.hw + Math.abs(p.uy) * p.hd
  const ey = Math.abs(p.uy) * p.hw + Math.abs(p.ux) * p.hd
  const { i0, i1, j0, j1 } = boxOf(f, p.x, p.y, ex + 0.5, ey + 0.5 / FORE)
  const eave = p.floor + p.wall
  for (let j = j0; j < j1; j++) {
    const dy = (j - oy) / FORE - p.y
    for (let i = i0; i < i1; i++) {
      const dx = i - ox - p.x
      const a = dx * p.ux + dy * p.uy
      const b = -dx * p.uy + dy * p.ux
      if (Math.abs(a) > p.hw || Math.abs(b) > p.hd) {
        continue
      }
      roofAt(p, a, b)
      const top = Math.round(eave + lean.up)
      const c = j * f.w + i
      if (top < f.top[c]) {
        continue
      }
      leave(p, a, b)
      const gable = (p.roof === ROOF.gable && exit.side === 2) || (p.roof === ROOF.gableEnd && exit.side === 1) || p.roof === ROOF.steps
      f.top[c] = top
      f.base[c] = p.floor
      f.eave[c] = gable ? top : p.roof === ROOF.flat ? eave : eave
      f.matTop[c] = p.matTop
      f.matWall[c] = gable && lean.up > 0 && p.matGable !== undefined ? p.matGable : p.matWall
      f.facing[c] = lean.la === 0 && lean.lb === 0 ? N_UP : roofLeaning(lean.la * p.ux - lean.lb * p.uy, lean.la * p.uy + lean.lb * p.ux)
      f.wallTo[c] = wallFacing(exit.x, exit.y)
      f.pattern[c] = p.pattern ?? PLAIN
      f.along[c] = Math.max(0, Math.min(255, Math.round(exit.along)))
      f.owner[c] = p.owner & FULL_TURN
    }
  }
}

export const CAP = { flat: 0, cone: 1, dome: 2, onion: 3 } as const

/* A round body: a tower, a silo, a dome, a hut. */
export interface Round {
  x: number
  y: number
  r: number
  floor: number
  wall: number
  cap: number
  rise: number
  matWall: number
  matTop: number
  pattern?: number
  owner: number
}

export function stampRound(f: Field, p: Round): void {
  const { ox, oy } = f.frame
  const { i0, i1, j0, j1 } = boxOf(f, p.x, p.y, p.r, p.r)
  const eave = p.floor + p.wall
  for (let j = j0; j < j1; j++) {
    const dy = (j - oy) / FORE - p.y
    for (let i = i0; i < i1; i++) {
      const dx = i - ox - p.x
      const d2 = (dx * dx + dy * dy) / (p.r * p.r)
      if (d2 > 1) {
        continue
      }
      const d = Math.sqrt(d2)
      const up = p.cap === CAP.cone ? p.rise * (1 - d) : p.cap === CAP.dome ? p.rise * Math.sqrt(1 - d2) : p.cap === CAP.onion ? p.rise * (d < 0.25 ? 1.3 - d : Math.sqrt(1 - d2) * 0.95) : 0
      const top = Math.round(eave + up)
      const c = j * f.w + i
      if (top < f.top[c]) {
        continue
      }
      const out = Math.sqrt(Math.max(0, p.r * p.r - dx * dx))
      f.top[c] = top
      f.base[c] = p.floor
      f.eave[c] = eave
      f.matTop[c] = p.matTop
      f.matWall[c] = p.matWall
      f.facing[c] = p.cap === CAP.flat || d < 0.22 ? N_UP : roofLeaning(dx, dy)
      f.wallTo[c] = wallFacing(dx, out)
      f.pattern[c] = p.pattern ?? PLAIN
      f.along[c] = Math.max(0, Math.min(255, Math.round(dx + p.r)))
      f.owner[c] = p.owner & FULL_TURN
    }
  }
}

/* A thin upright: a mast, a pole, a chimney one or two cells across. */
export function stampPole(f: Field, foot: Foot, height: number, mat: number, owner: number, wide = 1, tip = mat): void {
  const { x, y, floor } = foot
  const c = cellAt(f, x, y)
  const { i0, i1, j0, j1 } = f.clip
  const j = (c / f.w) | 0
  if (c < 0 || j < j0 || j >= j1) {
    return
  }
  for (let k = 0; k < wide; k++) {
    const at = c + k
    const i = (c % f.w) + k
    const top = floor + height
    if (i < i0 || i >= i1 || top < f.top[at]) {
      continue
    }
    f.top[at] = top
    f.base[at] = floor
    f.eave[at] = top
    f.matTop[at] = tip
    f.matWall[at] = mat
    f.facing[at] = N_UP
    f.wallTo[at] = wallFacing(k === 0 ? -0.5 : 0.5, 1)
    f.pattern[at] = PLAIN
    f.along[at] = k
    f.owner[at] = owner & FULL_TURN
  }
}

/* A tree or a bush: a round crown over its foot. */
export function stampCrown(f: Field, spot: Omit<Foot, 'floor'>, r: number, height: number, mat: number, owner: number, pointed = false): void {
  const { x, y } = spot
  const at = cellAt(f, x, y)
  if (at < 0) {
    return
  }
  const floor = f.ground[at]
  const foot = Math.round(height * 0.24)
  const { ox, oy } = f.frame
  const { i0, i1, j0, j1 } = boxOf(f, x, y, r, r)
  for (let j = j0; j < j1; j++) {
    const dy = (j - oy) / FORE - y
    for (let i = i0; i < i1; i++) {
      const dx = i - ox - x
      const d2 = (dx * dx + dy * dy) / (r * r)
      if (d2 > 1) {
        continue
      }
      const top = Math.round(floor + height * (pointed ? 1 - Math.sqrt(d2) * 0.85 : 0.55 + 0.45 * Math.sqrt(1 - d2)))
      const c = j * f.w + i
      if (top < f.top[c]) {
        continue
      }
      f.top[c] = top
      f.base[c] = floor
      f.eave[c] = floor + foot
      f.matTop[c] = mat
      f.matWall[c] = mat === M.palm ? M.trunk : M.coniferDark
      f.facing[c] = d2 < 0.16 ? N_UP : roofLeaning(dx, dy)
      f.wallTo[c] = wallFacing(dx, Math.sqrt(r * r - dx * dx) + 0.01)
      f.pattern[c] = PLAIN
      f.along[c] = 0
      f.owner[c] = owner & FULL_TURN
    }
  }
}
