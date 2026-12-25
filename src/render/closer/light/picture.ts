import { FACADE, facade } from '../build/facade'
import { PLAIN, type Field } from '../land/field'
import { M } from '../mats.constants'
import { PANES } from '../bake/plate'
import { N_UP } from './normals'

/* What each pixel of the picture shows: the material, the way it faces, how high it lies, and the cell of the field it belongs to. */
export interface Picture {
  w: number
  h: number
  mat: Uint8Array
  way: Uint8Array
  high: Int16Array
  cell: Int32Array
  /* 1 where a pixel lies in the crease of something: under an eave, behind an edge, at the foot of a wall. */
  crease: Uint8Array
  /* The windows of the picture, for the lamps: pixel by pixel, and which room each belongs to; light/windows.ts turns a room into the turn at which its light goes on. */
  panes: Int32Array
  rooms: Uint32Array
  paneCount: number
}

export function makePicture(w: number, h: number): Picture {
  const n = w * h
  return { w, h, mat: new Uint8Array(n), way: new Uint8Array(n), high: new Int16Array(n), cell: new Int32Array(n), crease: new Uint8Array(n), panes: new Int32Array(PANES), rooms: new Uint32Array(PANES), paneCount: 0 }
}

/* Forgets the windows of some columns; the first of those that come in their place is the number given. */
function dropPanes(p: Picture, from: number, to: number): number {
  let n = 0
  for (let k = 0; k < p.paneCount; k++) {
    const x = p.panes[k] % p.w
    if (x < from || x >= to) {
      p.panes[n] = p.panes[k]
      p.rooms[n++] = p.rooms[k]
    }
  }
  p.paneCount = n
  return n
}

/* Draws the field from above and aslant: column by column from the nearest row back, each cell showing its top and as much of its front as nothing nearer hides. Gives the number of its first new window. */
export function takePicture(f: Field, p: Picture, from = 0, to = p.w): number {
  const { w } = p
  const fresh = dropPanes(p, from, to)
  for (let i = from; i < to; i++) {
    let line = p.h
    for (let j = f.h - 1; j >= 0 && line > 0; j--) {
      const c = j * w + i
      const top = f.top[c]
      let y = j - top
      if (y >= line) {
        continue
      }
      if (y < 0) {
        y = 0
      }
      const front = c + w < f.top.length ? c + w : c
      const joined = f.owner[front] === f.owner[c]
      for (let row = line - 1; row > y; row--) {
        paintFront(f, p, c, row * w + i, j - row, joined)
      }
      const o = y * w + i
      p.mat[o] = f.matTop[c]
      p.way[o] = f.facing[c]
      p.high[o] = j - y
      p.cell[o] = c
      p.crease[o] = 0
      if (f.pattern[c] === FACADE.skylight && f.matTop[c] === M.pane) {
        /* A hall under glass is lit as one, early and late. */
        addPane(p, o, roomOf(f.owner[c], j) >>> 3)
      }
      line = y
    }
  }
  return fresh
}

/* A floor of an office is lit in long pieces, a home window by window. */
const wide = (pattern: number): boolean => pattern === FACADE.curtain || pattern === FACADE.ribbon

const roomOf = (owner: number, at: number): number => (Math.imul(owner + 1, 0x9e3779b1) ^ Math.imul(at, 0x85ebca6b)) >>> 0

function addPane(p: Picture, o: number, room: number): void {
  if (p.paneCount < p.panes.length) {
    p.panes[p.paneCount] = o
    p.rooms[p.paneCount++] = room
  }
}

function paintFront(f: Field, p: Picture, c: number, o: number, z: number, joined: boolean): void {
  p.cell[o] = c
  p.high[o] = z
  if (z > f.eave[c]) {
    p.mat[o] = f.matTop[c]
    p.way[o] = f.facing[c]
    p.crease[o] = 0
    return
  }
  p.way[o] = f.wallTo[c]
  p.crease[o] = z === f.eave[c] && !joined && f.eave[c] < f.top[c] ? 1 : 0
  if (f.pattern[c] === PLAIN) {
    p.mat[o] = f.matWall[c]
    return
  }
  const mat = facade(f.pattern[c], f.along[c], z - f.base[c], f.eave[c] - f.base[c], f.matWall[c], f.owner[c])
  p.mat[o] = mat
  if (mat === M.pane) {
    addPane(p, o, roomOf(f.owner[c], ((z - f.base[c]) >> 1) * 64 + (f.along[c] >> (wide(f.pattern[c]) ? 3 : 1))) >>> (f.pattern[c] === FACADE.fan ? 3 : 0))
  }
}

const GAP = 5

/* Darkens the pixel behind an edge, so a roof stands off the ground and the houses behind it, and the foot of a wall. */
export function crease(f: Field, p: Picture, from = 0, to = p.w): void {
  const { w, h, cell, high } = p
  for (let y = 0; y + 1 < h; y++) {
    for (let x = from; x < to; x++) {
      const o = y * w + x
      const near = cell[o + w]
      const far = cell[o]
      if (near === far) {
        continue
      }
      const rows = ((near / w) | 0) - ((far / w) | 0)
      if (rows > GAP && high[o + w] > high[o] + 2) {
        p.crease[o] = 1
      } else if (p.way[o] !== N_UP && f.owner[far] !== 0 && f.owner[near] === 0 && high[o] <= f.ground[near] + 1 && p.mat[o] !== M.pane) {
        p.crease[o + w] = 1
      }
    }
  }
}
