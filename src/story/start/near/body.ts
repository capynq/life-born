import { mix, smooth } from '../../base/math'
import type { Wear } from '../../paint/shipWear'
import { BELL, BELLS, DOME, GRAIN, HULL, PILOT, PODS, RODS, WING } from './near.constants'
import { eased, egg, hullTop, hullWide, turned, type Mesh } from './mesh'
import { bellPainter, domePainter, emberPainter, helmetPainter, hullPainter, podPainter, strutPainter, suitPainter, tubPainter, wingPainter } from './plates'
import type { Painter, Point, Surface } from './skin'

export interface Piece {
  f: Surface
  /* Fields along and about it, points of its skin the same way, and how many of those lie in half her length. */
  mesh: readonly [number, number]
  skin: readonly [number, number, number]
  from: (s: number, t: number) => Point
  paint: Painter
  hollow?: boolean
}

const podWide = (s: number): number => PODS.wide * Math.sqrt(Math.max(0.0001, 1 - Math.abs(s * 2 - 1) ** PODS.blunt))

const pod = ({ at, from, to }: { at: Point; from: number; to: number }): Surface => turned(at, from, to, podWide, PODS.flat)

/* Its fields lie closer at both ends, where it is round. */
const slowEnds = (f: Surface): Surface => (s, t) => f(eased(s), t)

/* A line from one side to the other as a round rod. */
const rod = (a: Point, b: Point, r: number): Surface => (s, t) => [mix(a[0], b[0], s) + Math.cos(t * Math.PI * 2) * r, mix(a[1], b[1], s), mix(a[2], b[2], s) + Math.sin(t * Math.PI * 2) * r]

/* The left wing's upper or lower side: thick at its front edge, thin at the back. */
const wing = (up: 1 | -1): Surface => (s, t) => {
  const { root, out, back, front, sweeps, thick, edge } = WING
  const v = root - out * t
  return [mix(back + v * sweeps.back, front + v * sweeps.front, s), v, up * (thick * Math.sqrt(Math.max(0, 1 - s)) * smooth(0, 0.5, s) + edge)]
}

const flared = (r: number, inner = 1) => (s: number): number => r * mix(BELL.throat, 1, Math.sqrt(s)) * inner

function middle(f: Surface): (s: number, t: number) => Point {
  return (s) => {
    const a = f(s, 0)
    const b = f(s, 0.5)
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
  }
}

/* All she is made of, in the order it is drawn; the dome comes apart, for one sees through it. */
function pieces(wear: Wear): Piece[] {
  const hull: Surface = (s, t) => {
    const u = mix(HULL.from, HULL.to, eased(s))
    const a = t * Math.PI * 2
    return [u, Math.cos(a) * hullWide(u), Math.sin(a) * hullTop(u)]
  }
  const left = slowEnds(pod(PODS.left))
  const right = slowEnds(pod(PODS.right))
  const { gone } = wear
  const round = (f: Surface, grain: Pick<Piece, 'mesh' | 'skin'>, paint: Painter, hollow = false): Piece => ({ f, ...grain, from: middle(f), paint, hollow })
  return [
    round(hull, GRAIN.hull, hullPainter(wear)),
    round(left, GRAIN.left, podPainter(false, gone.engine)),
    round(right, GRAIN.right, podPainter(true, gone.engine)),
    { f: wing(1), ...GRAIN.wing, from: (s, t) => { const p = wing(1)(s, t); return [p[0], p[1], -1] }, paint: wingPainter(wear, false) },
    { f: wing(-1), ...GRAIN.wing, from: (s, t) => { const p = wing(-1)(s, t); return [p[0], p[1], 1] }, paint: wingPainter(wear, true) },
    ...RODS.map(({ a, b, r }) => round(rod(a, b, r), GRAIN.rod, strutPainter)),
    ...BELLS.flatMap(({ at, r, long, heat }) => {
      const f = turned(at, 0, -long, flared(r))
      const inner = turned(at, 0, -long, flared(r, BELL.inner))
      return [round(f, GRAIN.bell, bellPainter), round(inner, GRAIN.bell, emberPainter(heat * gone.engine * 2), true)]
    }),
    { f: egg([DOME.u, 0, DOME.z], [DOME.a, DOME.b, DOME.deep], 1, 0.5), ...GRAIN.tub, from: () => [DOME.u, 0, DOME.z], paint: tubPainter, hollow: true },
    { f: egg(PILOT.at, PILOT.size, 0, 1), ...GRAIN.suit, from: () => PILOT.at, paint: suitPainter },
  ]
}

export const HEAD_AT: Point = PILOT.headAt

export interface Body {
  /* Hers, his head that turns by itself, and the glass over him. */
  parts: Mesh[]
  head: Mesh
  dome: Mesh
}

/* Every piece of her, his head and the glass last. */
export function allOf(wear: Wear): Piece[] {
  const head = egg([0, 0, 0], [PILOT.head, PILOT.head, PILOT.head], 0, 1)
  const dome = egg([DOME.u, 0, DOME.z], [DOME.a, DOME.b, DOME.high], 0, 0.5)
  return [
    ...pieces(wear),
    { f: head, ...GRAIN.head, from: () => [0, 0, 0], paint: helmetPainter },
    { f: dome, ...GRAIN.dome, from: () => [DOME.u, 0, DOME.z], paint: domePainter(wear) },
  ]
}
