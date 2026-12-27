import { clamp, hash, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { seenAt } from '../../hands/bench'
import type { Works } from '../../hands/works'
import type { Here } from '../../land/here'
import { ringOf, spark } from '../../land/near/rings'
import { pool } from '../../land/view/pool'
import type { Lifts } from '../../land/view/sky/starless'
import type { Arcs, Bolt, Spot, Wave } from '../arcs/arcs'
import { litAt } from '../arcs/lit'
import { BOLT, FLOOD, VOLT } from '../rod.constants'
import { SPARKS, ZIG } from './paint.constants'

const isNear = (p: Screen, x: number, y: number, r: number): boolean => x > -r && y > -r && x < p.w + r && y < p.h + r

/* A line that breaks at every step: `beat` breaks it anew. */
export function zigzag(a: Spot, b: Spot, seed: number, beat: number): Spot[] {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const d = Math.hypot(dx, dy) || 1
  const n = clamp(Math.round(d / ZIG.step), 2, ZIG.most)
  const wide = Math.min(ZIG.wide, d * ZIG.share)
  return Array.from({ length: n + 1 }, (_, k) => {
    const f = k / n
    const off = k === 0 || k === n ? 0 : (hash(seed * 31 + k, 951) - 0.5) * 2 * wide * Math.sqrt(4 * f * (1 - f)) + (hash(seed * 31 + k, 953 + beat) - 0.5) * wide * ZIG.shakes
    return { x: a.x + dx * f - (dy / d) * off, y: a.y + dy * f + (dx / d) * off }
  })
}

export function trace(p: Screen, all: readonly Spot[], c: RGB, a: number, by = 0): void {
  for (let k = 1; k < all.length; k++) {
    p.beam(all[k - 1].x + by, all[k - 1].y, all[k].x + by, all[k].y, c, a)
  }
}

/* One crack of light: a white heart, violet about it, and a few short arms. */
function bolt(p: Screen, here: Here, { from, to, much, t, seed }: Bolt, calm: boolean): void {
  const a = { x: here.x(from.x), y: here.flat(from.y) }
  const b = { x: here.x(to.x), y: here.flat(to.y) }
  const strong = (1 - t) ** 0.7 * (0.55 + 0.45 * much) * (calm ? 0.7 : 1)
  const beat = calm ? 0 : Math.floor(t * 5)
  const line = zigzag(a, b, seed, beat)
  trace(p, line, VOLT.rim, strong * 0.55, -1)
  trace(p, line, VOLT.rim, strong * 0.55, 1)
  trace(p, line, VOLT.own, strong)
  trace(p, line, VOLT.core, strong * (t < 0.6 ? 1 : 0.4))
  const long = Math.hypot(b.x - a.x, b.y - a.y)
  for (let k = 0; k < ZIG.arms * much; k++) {
    const at = line[1 + Math.floor(hash(seed * 7 + k, 957) * (line.length - 2))]
    const turn = Math.atan2(b.y - a.y, b.x - a.x) + (hash(seed * 7 + k, 958) - 0.5) * 2.4
    const far = Math.min(20, long * 0.3) * (0.5 + hash(seed * 7 + k, 959))
    trace(p, zigzag(at, { x: at.x + Math.cos(turn) * far, y: at.y + Math.sin(turn) * far }, seed * 7 + k, beat), VOLT.own, strong * 0.6)
  }
  p.glow(b.x, b.y, 11 + 9 * much, VOLT.own, strong * 0.8, 5)
  p.glow(a.x, a.y, 7, VOLT.own, strong * 0.5, 4)
}

/* All of them, their light on the land, and the sparks on what the rod would strike. */
export function paintBolts(p: Screen, { bench: { here }, hands: { rod } }: Works, t: number, calm: boolean): void {
  for (const k of rod.arcs.lights) {
    const [x, y] = [here.x(k.x), here.flat(k.y)]
    if (isNear(p, x, y, k.r)) {
      pool(p, x, y + 6, k.r, VOLT.own, k.much * (calm ? litAt(k.t, true) * 0.3 : litAt(k.t, false) ** 1.5 * 0.55), 7)
    }
  }
  for (const k of rod.arcs.bolts) {
    bolt(p, here, k, calm)
  }
  if (rod.aimed !== null) {
    const { at } = rod.aimed
    const { x, y } = rod.aimed.seen?.() ?? { x: at.col, y: seenAt(here, at) - 6 }
    crawls(p, here.x(x), here.flat(y), 6 + (rod.aimed.wide ?? 0) * 0.5, 0.4 + 0.6 * rod.share, t)
  }
}

/* Small sparks that run about a thing. */
export function crawls(p: Screen, x: number, y: number, r: number, a: number, t: number): void {
  for (let k = 0; k < SPARKS.n; k++) {
    const beat = Math.floor(t * SPARKS.beats + k * 0.4)
    const turn = hash(beat, 961 + k) * 6.283
    const at = { x: x + Math.cos(turn) * r, y: y + Math.sin(turn) * r * 0.8 }
    const on = turn + 0.7 + hash(beat, 971 + k)
    trace(p, zigzag(at, { x: x + Math.cos(on) * r, y: y + Math.sin(on) * r * 0.8 }, beat * 3 + k, 0), k % 2 === 0 ? VOLT.core : VOLT.own, a)
  }
}

/* It spreads over the water: a bright front, and behind it a net that crackles and dies. */
export function paintFloods(p: Screen, { bench: { here }, hands: { rod } }: Works, t: number, calm: boolean): void {
  for (const w of rod.arcs.waves) {
    flood(p, here, w, t, calm)
  }
}

function flood(p: Screen, here: Here, { flood: { drops, r, left, much, at } }: Wave, t: number, calm: boolean): void {
  const beat = Math.floor(t * (calm ? 4 : 15))
  drops.forEach((k, n) => {
    const x = here.x(k.col)
    const y = here.y(k.row, k.col)
    if (k.d > r || !isNear(p, x, y, 8)) {
      return
    }
    const front = clamp(1 - (r - k.d) / 16)
    const lot = hash(n * 17 + beat, 981)
    if (front > 0 ? lot < 0.75 : lot < 0.2) {
      const turn = hash(n + beat, 982) * 6.283
      const far = FLOOD.step * (0.9 + hash(n + beat, 983))
      const a = left * (0.35 + 0.65 * front) * (0.5 + 0.5 * much)
      trace(p, zigzag({ x, y }, { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far * 0.6 }, n + beat, 0), front > 0.3 ? VOLT.core : VOLT.own, a)
    } else if (lot > 0.93) {
      spark(p, x, y, VOLT.core, left * 0.8)
    }
  })
  if (r < drops[drops.length - 1].d) {
    ringOf(p, { x: here.x(at.col), y: here.y(at.row, at.col), rx: Math.max(2, r), ry: Math.max(1.2, r * 0.6), dashes: 14, much: 0.5, turned: r * 0.05 }, VOLT.own, 0.35 * left)
  }
}

/* What lights the dark for a blink, places of the screen; for calm eyes it is a breath of light, and several together are no brighter than one. */
export function blinks({ lights, calm }: Arcs, here: Here): Lifts[] {
  const all = lights.map((k) => ({ x: here.x(k.x), y: here.flat(k.y), r: k.r * (calm ? BOLT.calmLifts : BOLT.lifts), much: (calm ? litAt(k.t, true) : litAt(k.t, false) ** 1.2) * (0.45 + 0.55 * k.much) }))
  const least = calm ? BOLT.calmMuch / Math.max(1, all.reduce((sum, k) => sum + k.much, 0)) : 1
  return all.map((k) => ({ ...k, much: k.much * least }))
}
