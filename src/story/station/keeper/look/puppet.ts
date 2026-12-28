import { clamp, type RGB } from '../../../base/math'
import { BRASS, CLOTH, FRAME, PANE, PLATE, SEAM, STAINED } from '../../look/look.constants'
import { Plate } from '../../look/plate'
import { bar } from '../../look/shapes'
import type { Spot } from '../../plans/plan'
import { BONES, CHEST, HANGS, HEAD, JOINTS, SHELL, STRIDE } from './body.constants'

/* How it stands just now. Places are told from its soles, as if it looked to the right. */
export interface Pose {
  /* How far it has walked, in strides, and how much of a stride there is in its step, 0 to 1. */
  gait: number
  strides: number
  /* The way its lamp looks, 0 straight ahead, and how its head lies. */
  look: number
  tilt: number
  /* How far it has sunk together, 0 to 1, and leans forward. */
  sunk: number
  leans: number
  /* It hangs on a rail with nothing under it, 0 to 1. */
  hangs: number
  /* Where its far and its near hand are, or null where they hang. */
  hands: readonly [Spot | null, Spot | null]
  /* Its lantern is lifted off and held out, 0 to 1. */
  lifts: number
  /* An arm that was hurt once and does nothing any more. */
  lame: boolean
}

export const RESTS: Pose = { gait: 0, strides: 0, look: 0, tilt: 0, sunk: 0, leans: 0, hangs: 0, hands: [null, null], lifts: 0, lame: false }

/* Where a limb of two parts bends that goes from one place to another; `side` the way it bends. */
export function bent(from: Spot, to: Spot, [a, b]: readonly [number, number], side: 1 | -1): { mid: Spot; end: Spot } {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const far = Math.max(0.01, Math.hypot(dx, dy))
  const d = clamp(far, Math.abs(a - b) + 0.1, a + b - 0.1)
  const [ux, uy] = [dx / far, dy / far]
  const along = (a * a - b * b + d * d) / (2 * d)
  const off = Math.sqrt(Math.max(0, a * a - along * along)) * side
  return { mid: { x: from.x + ux * along - uy * off, y: from.y + uy * along + ux * off }, end: { x: from.x + ux * d, y: from.y + uy * d } }
}

const line = (p: Plate, a: Spot, b: Spot, wide: number, c: RGB): void => bar(p, a.x, a.y, b.x, b.y, wide, c)

/* Its shell, bent forward: plates that were set in where the old ones were gone, and a cloth somebody once tied about it. */
function shell(p: Plate, at: Spot, bend: number): void {
  const { rx, ry } = SHELL
  const [c, n] = [Math.cos(bend), Math.sin(bend)]
  for (let y = -9; y <= 9; y++) {
    for (let x = -9; x <= 9; x++) {
      const [u, v] = [(x * c + y * n) / rx, (-x * n + y * c) / ry]
      const d = u * u + (v < 0 ? v * v : v * v * 1.15)
      if (d > 1) {
        continue
      }
      const deep = v < -0.35 ? 3 : v < 0.25 ? 2 : 1
      const patch = u > 0.12 && v > -0.08 && v < 0.42
      const seam = Math.abs(v - 0.42) < 0.1 || (Math.abs(u - 0.12) < 0.09 && v < 0.42)
      p.put(at.x + x, at.y + y, seam ? SEAM : patch ? STAINED[deep] : v > 0.42 ? FRAME[deep] : PLATE[deep], u, v, Math.sqrt(1 - d))
    }
  }
  p.put(at.x - 4, at.y - 2, BRASS[3])
  p.put(at.x - 1, at.y + 1, BRASS[2])
}

function cloth(p: Plate, neck: Spot, sways: number): void {
  for (let k = 0; k < 8; k++) {
    const y = neck.y + 1 + (k > 4 ? 1 : 0)
    p.put(neck.x - 5 + k, y, CLOTH[k % 3 === 0 ? 1 : 2], 0, -0.6)
    p.put(neck.x - 5 + k, y + 1, CLOTH[1], 0, 0.3)
  }
  for (let k = 0; k < 6; k++) {
    const x = neck.x - 5 - k * (0.45 + sways * 0.3) + Math.sin(k + sways * 3) * 0.4
    p.put(x, neck.y + 2 + k, CLOTH[2 - (k % 2)], -0.4, 0)
    p.put(x - 1, neck.y + 2 + k, CLOTH[k > 3 ? 0 : 1], -0.6, 0)
  }
}

function leg(p: Plate, hip: Spot, foot: Spot, near: boolean): void {
  const { mid, end } = bent(hip, { x: foot.x, y: foot.y - 2 }, BONES.leg, -1)
  line(p, hip, mid, 3, FRAME[near ? 2 : 1])
  line(p, mid, end, 2, FRAME[near ? 1 : 0])
  p.put(mid.x, mid.y, near ? BRASS[2] : BRASS[0])
  for (let x = -2; x <= 3; x++) {
    p.put(end.x + x, end.y + 1, near ? (x === 3 ? PLATE[2] : PLATE[1]) : FRAME[1], x / 4, -0.5)
    if (x > -2 && x < 3) {
      p.put(end.x + x, end.y, near ? PLATE[2] : FRAME[2], 0, -0.8)
    }
  }
}

function arm(p: Plate, from: Spot, to: Spot, near: boolean): void {
  const { mid, end } = bent(from, to, BONES.arm, 1)
  if (near) {
    /* It stands off from the shell it hangs before. */
    line(p, from, mid, 6, SEAM)
    line(p, mid, end, 5, SEAM)
  }
  line(p, from, mid, near ? 4 : 3, near ? PLATE[2] : FRAME[1])
  line(p, mid, end, near ? 3 : 2, near ? FRAME[2] : FRAME[1])
  p.put(mid.x, mid.y, near ? BRASS[3] : BRASS[1])
  p.put(mid.x - 1, mid.y, near ? BRASS[2] : BRASS[0])
  if (near) {
    line(p, { x: from.x + 1, y: from.y - 1 }, { x: mid.x + 1, y: mid.y - 1 }, 1, PLATE[3])
  }
  const way = Math.atan2(end.y - mid.y, end.x - mid.x)
  for (const [k, a] of [-0.75, 0, 0.75].entries()) {
    const c = near ? (k === 1 ? PLATE[3] : PLATE[2]) : FRAME[2]
    line(p, end, { x: end.x + Math.cos(way + a) * 2.6, y: end.y + Math.sin(way + a) * 2.6 }, 1, c)
  }
}

/* A place of the lantern, from its middle: a cap with a ring to carry it by, a glass between ribs, and a foot. */
function lantern(u: number, v: number): RGB | null {
  const { cap, glass, ring } = HEAD
  if (v < cap.y0) {
    const d = Math.hypot(u, v - cap.y0)
    return d <= ring && d > ring - 1.1 ? FRAME[3] : null
  }
  if (v < cap.y1) {
    return Math.abs(u) > cap.half ? null : v < cap.y0 + 1 ? BRASS[3] : u < -2 ? STAINED[2] : BRASS[2]
  }
  if (Math.abs(u) > glass.half || v >= glass.y1) {
    return null
  }
  return v >= glass.y1 - 1 ? BRASS[1] : Math.abs(u) > glass.half - 1 ? FRAME[3] : PANE[1]
}

/* A lantern somebody carried once: its lamp is all the face it has. */
function head(p: Plate, neck: Spot, { look, tilt, lifts }: Pose): Spot {
  const { off, glass, goes } = HEAD
  const [c, n] = [Math.cos(tilt), Math.sin(tilt)]
  const at = { x: neck.x + Math.sin(tilt + 0.5) * off, y: neck.y - Math.cos(tilt + 0.5) * off }
  line(p, neck, at, 2, FRAME[2])
  at.x += HEAD.lifts.x * lifts
  at.y += HEAD.lifts.y * lifts
  for (let y = -10; y <= 10; y++) {
    for (let x = -10; x <= 10; x++) {
      const k = lantern(x * c + y * n, -x * n + y * c)
      if (k !== null) {
        p.put(at.x + x, at.y + y, k, (x * c + y * n) / 5, -0.3, 0.8)
      }
    }
  }
  const [lx, ly] = [Math.cos(look) * goes, glass.mid + Math.sin(look) * 0.9]
  return { x: at.x + lx * c - ly * n, y: at.y + lx * n + ly * c }
}

/* What its feet do in a stride: how far before it each is, and how high. */
function feet({ gait, strides, hangs, sunk }: Pose): [Spot, Spot] {
  const at = (f: number, k: number): Spot => {
    const t = ((gait + f) % 1 + 1) % 1
    const back = t < 0.62
    const x = back ? 1 - (t / 0.62) * 2 : -1 + ((t - 0.62) / 0.38) * 2
    const y = back ? 0 : -Math.sin(((t - 0.62) / 0.38) * Math.PI) * STRIDE.lift
    const stands = k === 0 ? 3 : -3
    const walks = { x: stands * (1 - strides) + x * STRIDE.wide * strides, y: y * strides }
    const drifts = { x: -9 - k * 3, y: -5 + k * 3 }
    return { x: walks.x + (drifts.x - walks.x) * hangs + sunk * (k === 0 ? 3 : -1), y: walks.y + (drifts.y - walks.y) * hangs }
  }
  return [at(0.5, 0), at(0, 1)]
}

/* All of it on a sheet of its own. Where its lamp is comes back, and what burns in its chest, from its soles. */
export function lays(p: Plate, pose: Pose): { lamp: Spot; chest: Spot } {
  const { gait, strides, sunk, hangs, leans, hands, lame } = pose
  const bob = Math.abs(Math.sin(gait * Math.PI * 2)) * STRIDE.sinks * strides
  const low = sunk * 7 + bob - hangs * 2
  const fore = leans * 5 + sunk * 2
  const hold = (k: Spot, much = 1): Spot => ({ x: k.x + fore * much, y: k.y + low })
  const [farFoot, nearFoot] = feet(pose)
  const swing = Math.sin(gait * Math.PI * 2) * STRIDE.swing * strides
  const hang = (k: 0 | 1): Spot => {
    const by = HANGS[k]
    const droops = k === 1 && lame ? -4 : 0
    return { x: by.x + fore + (k === 0 ? -swing : lame ? 0 : swing) + droops, y: Math.min(-1, by.y + low * 0.7) }
  }
  leg(p, hold(JOINTS.hips[0], 0.3), farFoot, false)
  arm(p, hold(JOINTS.arms[0]), hands[0] ?? hang(0), false)
  leg(p, hold(JOINTS.hips[1], 0.3), nearFoot, true)
  const [at, bend] = [hold(SHELL), SHELL.bend + leans * 0.5 + sunk * 0.4]
  shell(p, at, bend)
  const neck = hold(JOINTS.neck)
  const lamp = head(p, neck, pose)
  cloth(p, neck, strides * 0.5 + hangs * 0.8)
  arm(p, hold(JOINTS.arms[1]), lame ? hang(1) : (hands[1] ?? hang(1)), true)
  const [c, n] = [Math.cos(bend), Math.sin(bend)]
  return { lamp, chest: { x: at.x + CHEST.x * c - CHEST.y * n, y: at.y + CHEST.x * n + CHEST.y * c } }
}
