import { ERA } from '../../../../systems/world/config'
import { CAP, ROOF, stampCrown, stampPole, stampPrism, stampRound, type Field } from '../../land/field'
import { unitOf } from '../../land/noise'
import { M } from '../../mats.constants'
import { FAMILY } from '../../types'
import { FACADE } from '../facade'
import { treesOf } from '../style'
import { station } from './station'

/* The place the new town grows round: what stands on it says which age it is, and in the last ages whose town. `tall` is the room over its foot in picture pixels. */
export interface Great {
  x: number
  y: number
  r: number
  floor: number
  era: number
  seed: number
  owner: number
  tall: number
}

const TAU = Math.PI * 2

/* Hill people build a hill: terrace over terrace of homes and gardens, a stream falling down its front. */
function mountain(f: Field, g: Great, full: boolean): void {
  const levels = full ? 8 : 4
  const high = Math.min(g.tall, full ? 78 : 30)
  let floor = g.floor
  for (let k = 0; k < levels; k++) {
    const t = k / levels
    const wall = Math.round((high / levels) * (0.8 + t * 0.4))
    const r = g.r * (1.06 - t * (full ? 0.86 : 0.7))
    const [dx, dy] = [(unitOf(g.seed, 10 + k) - 0.5) * 5 * t, -t * 4.5]
    stampRound(f, { x: g.x + dx, y: g.y + dy, r, floor, wall, cap: CAP.flat, rise: 0, matWall: (k & 1) === 0 ? M.stoneA : M.plasterA, matTop: M.garden, pattern: FACADE.ribbon, owner: g.owner + k })
    const n = Math.round(r * 1.5)
    for (let q = 0; q < n; q++) {
      const a = (q / n) * TAU + unitOf(g.seed, 40 + k * 32 + q) * 0.3
      stampPole(f, { x: g.x + dx + Math.cos(a) * (r - 0.9), y: g.y + dy + Math.sin(a) * (r - 0.9), floor: floor + wall }, 2 + (q & 1), M.leafC, g.owner + k, 2, q % 5 === 0 ? M.blossom : M.leafA)
    }
    floor += wall
  }
}

/* Desert people raise a shade: great cloths hung from masts over a cool garden, higher toward the middle. */
function veil(f: Field, g: Great, full: boolean): void {
  const n = full ? 7 : 4
  const high = Math.min(g.tall, full ? 74 : 34)
  stampRound(f, { x: g.x, y: g.y, r: g.r, floor: g.floor, wall: 4, cap: CAP.flat, rise: 0, matWall: M.plasterA, matTop: M.garden, pattern: FACADE.arcade, owner: g.owner })
  for (let k = 0; k < n; k++) {
    const a = k === 0 ? 0 : ((k + unitOf(g.seed, 10 + k) * 0.5) / (n - 1)) * TAU
    const d = k === 0 ? 0 : g.r * (0.5 + unitOf(g.seed, 20 + k) * 0.16)
    const tip = k === 0 ? high : high * (0.34 + unitOf(g.seed, 30 + k) * 0.3)
    const [x, y] = [g.x + Math.cos(a) * d, g.y + Math.sin(a) * d]
    const r = k === 0 ? g.r * 0.74 : g.r * 0.5
    /* A hung cloth is hollow-sided: steep by its mast, wide at its hem. */
    for (let q = 0; q < 4; q++) {
      const s = (q + 1) / 4
      /* Each piece climbs to where the next, steeper one begins. */
      stampRound(f, { x, y, r: r * s * s + 0.6, floor: g.floor, wall: Math.round(6 + (tip - 6) * (1 - s) ** 1.5), cap: CAP.cone, rise: ((tip - 6) * ((1 - (s - 0.25)) ** 1.5 - (1 - s) ** 1.5)) / (1 - ((s - 0.25) / s) ** 2), matWall: M.canvasDark, matTop: k % 3 === 1 ? M.peopleA : k % 3 === 2 ? M.peopleC : M.canvas, owner: g.owner + k })
    }
    stampPole(f, { x, y, floor: g.floor }, Math.round(tip + 5), M.steelB, g.owner + k, 1, M.peopleA)
  }
}

/* Cold people let ice grow: shafts of it close together, the tallest in the middle, gardens under domes at their feet. */
function icehold(f: Field, g: Great, full: boolean): void {
  const n = full ? 12 : 6
  const high = Math.min(g.tall, full ? 88 : 44)
  for (let k = n - 1; k >= 0; k--) {
    const a = k * 2.4 + unitOf(g.seed, 10)
    const d = k === 0 ? 0 : g.r * (0.26 + 0.62 * (k / n))
    const s = 3.4 - 1.5 * (k / n)
    const tall = high * (k === 0 ? 1 : (0.92 - 0.72 * (k / n)) * (0.7 + unitOf(g.seed, 20 + k) * 0.35))
    const turn = unitOf(g.seed, 30 + k) * TAU
    const wall = Math.round(tall * 0.78)
    stampPrism(f, { x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d, ux: Math.cos(turn), uy: Math.sin(turn), hw: s, hd: s * 0.86, floor: g.floor, wall, roof: ROOF.hip, rise: tall - wall, matWall: M.iceWall, matTop: k % 3 === 0 ? M.glassC : M.iceWall, pattern: FACADE.crystal, owner: g.owner + k })
  }
  for (let k = 0; k < (full ? 5 : 3); k++) {
    const a = 0.5 + (k / 4) * 2.4
    stampRound(f, { x: g.x + Math.cos(a) * g.r * 0.92, y: g.y + Math.sin(a) * g.r * 0.92, r: 3.4, floor: g.floor, wall: 1, cap: CAP.dome, rise: 4, matWall: M.steelA, matTop: M.glassC, owner: g.owner + 20 + k })
  }
}

/* Sea people grow a shell: chamber after chamber round a slender light, each larger than the last, the widest at the back. */
function nautilus(f: Field, g: Great, full: boolean): void {
  const n = full ? 19 : 10
  const turns = full ? 2.1 : 1.15
  const sense = unitOf(g.seed, 11) > 0.5 ? 1 : -1
  const wide = g.r * (full ? 0.72 : 0.6)
  for (let k = 0; k < n; k++) {
    const back = (1 - k / (n - 1)) * turns
    const a = -Math.PI / 2 - 0.7 * sense - sense * back * TAU
    const d = wide * 2.15 ** -back
    const r = d * 0.44 + 0.7
    stampRound(f, { x: g.x + Math.cos(a) * d, y: g.y + 2 + Math.sin(a) * d, r, floor: g.floor, wall: Math.round(2 + r * 1.15), cap: CAP.dome, rise: r * 1.15, matWall: M.shell, matTop: k % 3 === 2 ? M.coralB : k % 6 === 4 ? M.peopleB : M.shell, pattern: FACADE.ports, owner: g.owner + k })
  }
  const high = Math.min(g.tall - 8, full ? 58 : 30)
  stampRound(f, { x: g.x, y: g.y + 1, r: 2.3, floor: g.floor, wall: high, cap: CAP.dome, rise: 4, matWall: M.shell, matTop: M.peopleB, pattern: FACADE.ports, owner: g.owner + n })
  for (const [z, r] of [[0.52, 4.6], [0.76, 3.7]] as const) {
    stampRound(f, { x: g.x, y: g.y + 1, r, floor: g.floor + Math.round(high * z), wall: 2, cap: CAP.flat, rise: 0, matWall: M.shell, matTop: M.garden, pattern: FACADE.ribbon, owner: g.owner + n + 1 })
  }
  stampPole(f, { x: g.x, y: g.y + 1, floor: g.floor }, high + 9, M.steelB, g.owner + n, 1, M.lamp)
}

/* People of the dark sea raise a crown of arms, as the flowers of their sea have it: slender lights at every height on a mound of coral, the longest in the middle. */
function crown(f: Field, g: Great, full: boolean): void {
  const n = full ? 90 : 44
  const high = Math.min(g.tall - 4, full ? 76 : 44)
  const mound = full ? 11 : 7
  stampRound(f, { x: g.x, y: g.y, r: g.r, floor: g.floor, wall: 2, cap: CAP.flat, rise: 0, matWall: M.stoneDark, matTop: M.garden, owner: g.owner })
  stampRound(f, { x: g.x, y: g.y, r: g.r * 0.78, floor: g.floor, wall: 5, cap: CAP.dome, rise: mound, matWall: M.shell, matTop: M.coralA, pattern: FACADE.ribbon, owner: g.owner + 1 })
  for (let k = 0; k < n; k++) {
    const t = Math.sqrt((k + 0.5) / n)
    const a = k * 2.39996 + unitOf(g.seed, 10)
    const d = g.r * 0.74 * t
    const foot = 4 + Math.round(mound * Math.sqrt(1 - t * t))
    const tall = Math.round((high - foot) * (1 - t * 0.86) * (0.55 + 0.45 * unitOf(g.seed, 100 + k)))
    stampPole(f, { x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d, floor: g.floor }, foot + tall, k % 3 === 0 ? M.coralB : M.coralA, g.owner + 2 + (k % 3), 1, k % 7 === 0 ? M.lamp : M.glow)
  }
}

/* The square of the space age: three towers round an open floor. */
function trio(f: Field, g: Great): void {
  for (let k = 0; k < 3; k++) {
    const a = -Math.PI / 2 + (k - 1) * 1.25
    const tall = Math.min(g.tall, [44, 66, 52][k] * (0.85 + unitOf(g.seed, 10 + k) * 0.3))
    const at = { x: g.x + Math.cos(a) * g.r * 0.62, y: g.y + Math.sin(a) * g.r * 0.62 }
    stampPrism(f, { ...at, ux: 1, uy: 0, hw: 3.6, hd: 3.6, floor: g.floor, wall: Math.round(tall * 0.72), roof: ROOF.flat, rise: 0, matWall: M.steelA, matTop: M.flatB, pattern: FACADE.curtain, owner: g.owner + k })
    stampPrism(f, { ...at, ux: 1, uy: 0, hw: 2.4, hd: 2.4, floor: g.floor, wall: Math.round(tall), roof: ROOF.flat, rise: 0, matWall: M.concreteA, matTop: M.garden, pattern: FACADE.ribbon, owner: g.owner + k })
    if (k === 1) {
      stampPole(f, { x: at.x, y: at.y, floor: g.floor }, Math.round(tall) + 10, M.steelB, g.owner + k)
    }
  }
}

const GREAT: Readonly<Record<number, (f: Field, g: Great, full: boolean) => void>> = { [FAMILY.riverstone]: mountain, [FAMILY.sandcourt]: veil, [FAMILY.frostholm]: icehold, [FAMILY.tidewright]: nautilus, [FAMILY.deepglow]: crown }

export function raiseGreat(f: Field, family: number, g: Great): void {
  if (g.era >= ERA.interstellar) {
    GREAT[family](f, g, g.era >= ERA.mega)
    return
  }
  if (g.era === ERA.space) {
    trio(f, g)
  } else {
    const sand = family === FAMILY.sandcourt
    station(f, { x: g.x, y: g.y - 1, floor: g.floor }, g.r, sand ? M.plasterA : family === FAMILY.tidewright ? M.shell : M.stoneA, sand ? M.peopleA : M.copper, g.owner)
  }
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * TAU
    if (Math.sin(a) > -0.2) {
      stampCrown(f, { x: g.x + Math.cos(a) * (g.r - 1), y: g.y + Math.sin(a) * (g.r - 1) }, 1.4, 4.4, treesOf(family)[k % 2], g.owner + 40 + k)
    }
  }
}
