import { ERA } from '../../../../systems/world/config'
import { CAP, ROOF, stampCrown, stampPole, stampPrism, stampRound, type Field } from '../../land/field'
import { M } from '../../mats.constants'
import { FAMILY } from '../../types'
import { FACADE } from '../facade'

/* The ground a landmark stands on, and the age it was last built up in. */
export interface Ground {
  x: number
  y: number
  floor: number
  era: number
  owner: number
  /* Which of its people's forms it takes. */
  form: number
}

const UP = { ux: 1, uy: 0 }

/* Where a part stands from the middle of its ground, and how high over it. */
type Off = readonly [dx: number, dy: number, from: number]
/* How high its wall is, what covers it and how high that rises. */
type Up = readonly [wall: number, cover: number, rise: number]
type Mats = readonly [wall: number, top: number]

function block(f: Field, g: Ground, [dx, dy, from]: Off, [hw, hd]: readonly [number, number], [wall, roof, rise]: Up, [matWall, matTop]: Mats, pattern: number): void {
  stampPrism(f, { ...UP, x: g.x + dx, y: g.y + dy, hw, hd, floor: g.floor + from, wall, roof, rise, matWall, matTop, matGable: matWall, pattern, owner: g.owner })
}

function round(f: Field, g: Ground, [dx, dy, from]: Off, r: number, [wall, cap, rise]: Up, [matWall, matTop]: Mats, pattern: number = FACADE.plain): void {
  stampRound(f, { x: g.x + dx, y: g.y + dy, r, floor: g.floor + from, wall, cap, rise, matWall, matTop, pattern, owner: g.owner })
}

/* Hill people: standing stones, then a great church (or a clock hall) of two towers that every later age keeps. */
function riverstone(f: Field, g: Ground): void {
  if (g.era <= ERA.villages) {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2
      stampPole(f, { x: g.x + Math.cos(a) * 5, y: g.y + Math.sin(a) * 4.6, floor: g.floor }, 4 + (k % 3), M.stoneA, g.owner, 2)
    }
    return
  }
  const spire = g.era >= ERA.earlyModern ? 17 : 11
  block(f, g, [0, -1.5, 0], [3.4, 6.4], [10, ROOF.gableEnd, 6], [M.stoneA, M.slate], FACADE.hall)
  block(f, g, [0, -2.5, 0], [7.4, 2.4], [9, ROOF.gable, 5], [M.stoneA, M.slate], FACADE.hall)
  const towers = g.form === 0 ? [-4.4, 4.4] : [0]
  for (const dx of towers) {
    block(f, g, [dx, 4.4, 0], [2, 2], [g.form === 0 ? 17 : 22, ROOF.hip, spire], [M.stoneB, g.form === 0 ? M.slateDark : M.copper], FACADE.slits)
  }
}

/* Desert people: a stepped mound, or a great dome between slim towers. */
function sandcourt(f: Field, g: Ground): void {
  if (g.era <= ERA.villages) {
    block(f, g, [0, 0, 0], [6, 5], [3, ROOF.flat, 0], [M.adobeB, M.adobeA], FACADE.plain)
    block(f, g, [0, -1, 3], [3.4, 3], [4, ROOF.flat, 0], [M.adobeA, M.adobeB], FACADE.hut)
    return
  }
  if (g.form === 0) {
    const steps = g.era >= ERA.earlyModern ? 5 : 4
    for (let k = 0; k < steps; k++) {
      block(f, g, [0, -k * 0.5, k * 4], [9 - k * 1.75, 7 - k * 1.3], [4, ROOF.flat, 0], [k % 2 === 0 ? M.adobeB : M.adobeA, k === steps - 1 ? M.peopleA : M.sand], k === steps - 1 ? FACADE.arcade : FACADE.plain)
    }
    for (let q = 0; q < 10; q++) {
      block(f, g, [0, 7.4 - q * 0.8, 0], [1.3, 0.6], [1 + q * 1.8, ROOF.flat, 0], [M.plasterB, M.plasterA], FACADE.plain)
    }
    return
  }
  block(f, g, [0, 0, 0], [8, 6], [7, ROOF.flat, 0], [M.plasterA, M.paving], FACADE.arcade)
  round(f, g, [0, -0.5, 7], 5, [3, CAP.onion, 7], [M.plasterA, M.peopleA], FACADE.slits)
  for (const [dx, dy] of [[-8, 5], [8, 5], [-8, -5], [8, -5]] as const) {
    round(f, g, [dx, dy, 0], 1.3, [20, CAP.cone, 4], [M.plasterA, M.peopleA])
  }
}

/* Cold people: a hall of roof over roof, dark wood with beasts on its ridges, or a round one. */
function frostholm(f: Field, g: Ground): void {
  if (g.era <= ERA.villages) {
    block(f, g, [0, 0, 0], [7.4, 3.4], [2, ROOF.gable, 6], [M.timberDark, M.turf], FACADE.hut)
    return
  }
  const tiers = g.era >= ERA.earlyModern ? 4 : 3
  for (let k = 0; k < tiers; k++) {
    const s = 1 - k * 0.24
    block(f, g, [0, 0, k * 6], [7.6 * s, 6 * s], [4, k === tiers - 1 ? ROOF.hip : g.form === 0 ? ROOF.gable : ROOF.hip, k === tiers - 1 ? 12 : 5], [M.timberDark, k % 2 === 0 ? M.shingle : M.slateDark], FACADE.hall)
  }
  for (const dx of [-7, 7]) {
    stampPole(f, { x: g.x + dx, y: g.y + 6, floor: g.floor }, 11, M.timberDark, g.owner, 1, M.peopleA)
  }
}

/* Sea people: a light over the water on a shell, higher in every age. */
function tidewright(f: Field, g: Ground): void {
  if (g.era <= ERA.villages) {
    round(f, g, [0, 0, 0], 5, [2, CAP.cone, 6], [M.timber, M.thatch], FACADE.hut)
    stampPole(f, { x: g.x + 5, y: g.y + 2, floor: g.floor }, 14, M.timberDark, g.owner, 1, M.peopleA)
    return
  }
  round(f, g, [-2, 0, 0], 7, [3, CAP.dome, 5], [M.shell, M.shell], FACADE.arcade)
  round(f, g, [-5, 2, 0], 4, [3, CAP.dome, 3], [M.coralB, M.peopleB], FACADE.arcade)
  const tall = 18 + g.era * 3
  round(f, g, [4, 0, 0], 2.6, [Math.round(tall * 0.55), CAP.flat, 0], [M.shell, M.stoneA], FACADE.slits)
  round(f, g, [4, 0, Math.round(tall * 0.55)], 1.8, [Math.round(tall * 0.45), CAP.flat, 0], [M.peopleA, M.stoneA])
  round(f, g, [4, 0, tall], 1.5, [3, CAP.cone, 3], [M.pane, M.metalB])
}

/* People of the dark sea: a light they keep, on a mound of black stone in a ring of lesser ones. */
function deepglow(f: Field, g: Ground): void {
  const old = g.era <= ERA.villages
  const tall = old ? 6 : 12 + g.era * 2
  const n = old ? 5 : 8
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI * 2
    stampPole(f, { x: g.x + Math.cos(a) * 8, y: g.y + Math.sin(a) * 7, floor: g.floor }, old ? 3 : 7, M.stoneDark, g.owner, 1, M.glow)
  }
  for (let k = 0; k < (old ? 1 : 3); k++) {
    round(f, g, [0, 0, k * 2], 5.6 - k * 1.4, [2, CAP.flat, 0], [M.stoneDark, k % 2 === 0 ? M.stoneB : M.stoneDark])
  }
  round(f, g, [0, 0, 0], old ? 1 : 1.6, [tall, CAP.flat, 0], [M.stoneDark, M.stoneB], FACADE.slits)
  round(f, g, [0, 0, tall], old ? 1.6 : 2.6, [1, CAP.dome, old ? 2 : 2.4], [M.glowSoft, M.glowSoft])
  round(f, g, [0, 0, tall], old ? 0.8 : 1.4, [1, CAP.dome, old ? 2 : 3.4], [M.glow, M.glow])
}

const FORMS: Readonly<Record<number, (f: Field, g: Ground) => void>> = { [FAMILY.riverstone]: riverstone, [FAMILY.sandcourt]: sandcourt, [FAMILY.frostholm]: frostholm, [FAMILY.tidewright]: tidewright, [FAMILY.deepglow]: deepglow }

/* What a people is known by, in the middle of its town. */
export function raiseLandmark(f: Field, family: number, g: Ground): void {
  if (g.era === ERA.camps) {
    stampPole(f, { x: g.x, y: g.y, floor: g.floor }, 12, M.timberDark, g.owner, 1, M.peopleA)
    stampPole(f, { x: g.x + 1, y: g.y, floor: g.floor + 6 }, 5, M.peopleA, g.owner)
    return
  }
  FORMS[family](f, g)
  if (g.era >= ERA.space) {
    for (const [dx, dy] of [[-9, 7], [9, 7], [-10, 0], [10, 0]] as const) {
      stampCrown(f, { x: g.x + dx, y: g.y + dy }, 1.8, 6, family === FAMILY.sandcourt ? M.palm : M.leafA, g.owner + 1)
    }
  }
}
