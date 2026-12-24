import { smoothstep } from './flight'
import { NOMINAL_TURN, ORBIT_FLAT, ORBIT_LEAVE, ORBIT_ROOM, ORBIT_SHARE, SLOW_SHARE } from './sceneTraffic.constants'

/* The one way a craft flies between two bodies (LB-141), the same at every zoom: round the world it leaves, from behind it, out onto the transfer arc, and round the world it reaches and in behind it. The rounds are laid in the worlds' own radii, so far off they are a pixel or two and near they fill the view.

A round ends at the bearing of the other world, which moves as worlds do, so a way that always began behind its world would swap a whole turn for none in one frame. Each craft therefore keeps the turn it set out on until it is out of sight: its winding, picked when its trip begins for the world it leaves, and half way or sooner for the world it reaches. */

const TAU = 2 * Math.PI
const BEHIND = -Math.PI / 2
const swept = { x: 0, y: 0 }
/* What is the same all along one arc round the star, worked out once a way: its bearing at A and the angle swept from there, its distance from the star at A and the rise to B, and for a pair's other star its bearing and distance, the half angle its disc covers and the distance that clears it on the side passed. */
const arc = { th: 0, by: 0, from: 0, rise: 0, past: 0, d: 0, half: 0, clear: 0, outside: false }
const ROUND = 22
const MID = 32
const POINTS = 2 * (ROUND + 1) + MID

export interface End {
  x: number
  y: number
  /* 0 for a point in space. */
  r: number
}

/* What a lane's ways are laid from this draw. */
export interface Lay {
  a: End
  b: End
  /* The arc's control point. */
  cx: number
  cy: number
  /* A lane between worlds goes round its star instead: the star's place, the angle swept from A to B round it (NaN for a lane that bends through its control point) and how far the arc stands out in the middle. */
  sx: number
  sy: number
  turn: number
  bulge: number
  /* A pair's other star (r 0 for none) and the radius of the first. */
  past: End
  sun: number
  low: number
  outA: number
  outB: number
  /* The other world's bearing from each end, carried on past whole turns. */
  bearA: number
  bearB: number
  /* The craft go no further than the round at A (a ring's shuttle). */
  dock: boolean
  /* Lengths in pixels: each round at its nominal turn, the arc between, and the three together. */
  roundA: number
  mid: number
  roundB: number
  len: number
  /* The share of a trip each end's round takes: the lengths' shares of a lane laid in true sizes (craftLane.ts), so no zoom moves a craft along its way. */
  takeA: number
  takeB: number
}

export interface Way {
  n: number
  x: Float64Array
  y: Float64Array
  /* How far before the world it is at (over 0, 1 at its middle) or behind it, and which world that is: 0 A, 1 B, -1 between them. */
  z: Float64Array
  at: Int8Array
  s: Float64Array
  /* How far along the round at A ends and the round at B begins. */
  endA: number
  startB: number
  len: number
}

export interface Spot {
  x: number
  y: number
  z: number
  at: number
  /* The way's heading there, toward B. */
  a: number
}

export const newLay = (): Lay => ({ a: { x: 0, y: 0, r: 0 }, b: { x: 0, y: 0, r: 0 }, cx: 0, cy: 0, sx: 0, sy: 0, turn: Number.NaN, bulge: 0, past: { x: 0, y: 0, r: 0 }, sun: 0, low: 0, outA: 0, outB: 0, bearA: Number.NaN, bearB: Number.NaN, dock: false, roundA: 0, mid: 0, roundB: 0, len: 1, takeA: 0, takeB: 0 })

export const newWay = (): Way => ({ n: 0, x: new Float64Array(POINTS), y: new Float64Array(POINTS), z: new Float64Array(POINTS), at: new Int8Array(POINTS), s: new Float64Array(POINTS), endA: 0, startB: 0, len: 0 })

export const carried = (was: number, now: number): number => (Number.isNaN(was) ? now : now + TAU * Math.round((was - now) / TAU))

const nominalRound = (r: number, low: number, out: number): number => r * TAU * NOMINAL_TURN * (low + (out - low) * 0.35)

/* Takes the arc of `l` round its star, from tip to tip of its two rounds: the angle is the one nearest the lane's. */
function aimArc(l: Lay, outside: boolean): void {
  const ax = l.a.x + l.a.r * l.outA * Math.cos(l.bearA) - l.sx
  const ay = l.a.y + l.a.r * l.outA * Math.sin(l.bearA) - l.sy
  const bx = l.b.x + l.b.r * l.outB * Math.cos(l.bearB) - l.sx
  const by = l.b.y + l.b.r * l.outB * Math.sin(l.bearB) - l.sy
  arc.th = Math.atan2(ay, ax)
  arc.by = carried(l.turn, Math.atan2(by, bx) - arc.th)
  arc.from = Math.hypot(ax, ay)
  arc.rise = Math.hypot(bx, by) - arc.from
  const { x, y, r } = l.past
  arc.d = Math.hypot(x - l.sx, y - l.sy)
  arc.half = 0
  arc.outside = outside
  if (r > 0 && arc.d > 0) {
    arc.past = Math.atan2(y - l.sy, x - l.sx)
    arc.half = Math.asin(Math.min(1, (r + 1) / arc.d))
    arc.clear = outside ? arc.d + r + 1 : Math.max(l.sun + 2, arc.d - r - 1)
  }
}

const reach = (l: Lay, t: number): number => arc.from + arc.rise * t + l.bulge * Math.sin(Math.PI * t)

/* Whether the arc of `l` as it stands now passes a pair's other star on the far side from the first. */
export function passesOutside(l: Lay): boolean {
  if (l.past.r <= 0 || Number.isNaN(l.turn)) {
    return false
  }
  aimArc(l, false)
  const off = arc.past - arc.th
  const t = arc.by === 0 ? 0 : (off - TAU * Math.round((off - arc.by / 2) / TAU)) / arc.by
  return reach(l, Math.min(1, Math.max(0, t))) > arc.d
}

/* Where the arc stands at share `t`: the angle goes evenly and the distance from the star with it, further out by the bulge in the middle, so it never comes nearer the star than its ends do. Where it would run into a pair's other star it goes round it, on the side its craft set out to take. */
function sweep(l: Lay, t: number, out: { x: number; y: number }): void {
  const th = arc.th + arc.by * t
  let rho = reach(l, t)
  if (arc.half > 0 && (arc.outside ? rho < arc.clear : rho > arc.clear)) {
    const off = Math.abs(th - arc.past - TAU * Math.round((th - arc.past) / TAU))
    rho += (arc.clear - rho) * smoothstep(2 - off / arc.half)
  }
  out.x = l.sx + rho * Math.cos(th)
  out.y = l.sy + rho * Math.sin(th)
}

function ends(l: Lay, a: End, b: End, low: number): void {
  Object.assign(l.a, a)
  Object.assign(l.b, b)
  l.low = low
  l.dock = false
  const share = Math.min(1, (ORBIT_SHARE * Math.hypot(b.x - a.x, b.y - a.y)) / Math.max(1e-6, ORBIT_LEAVE * (a.r + b.r)))
  l.outA = Math.max(low + ORBIT_ROOM, ORBIT_LEAVE * share)
  l.outB = l.outA
}

/* The rounds' bearings and the lengths, the arc leaving A along (ax, ay) from it, reaching B from (bx, by) and `arc` long between the two middles. */
function lengths(l: Lay, ax: number, ay: number, bx: number, by: number, arc: number): void {
  l.bearA = carried(l.bearA, Math.atan2(ay, ax))
  l.bearB = carried(l.bearB, Math.atan2(by, bx))
  l.roundA = nominalRound(l.a.r, l.low, l.outA)
  l.roundB = nominalRound(l.b.r, l.low, l.outB)
  l.mid = Math.max(1, arc - (l.a.r + l.b.r) * l.outA)
  l.len = l.roundA + l.mid + l.roundB
}

/* Takes a lane's two ends as drawn now. The arc bulges `bend` of its length to the left of A to B. */
export function layLane(l: Lay, a: End, b: End, bend: number, low: number): void {
  const dx = b.x - a.x
  const dy = b.y - a.y
  ends(l, a, b, low)
  l.turn = Number.NaN
  l.cx = (a.x + b.x) / 2 - bend * dy
  l.cy = (a.y + b.y) / 2 + bend * dx
  lengths(l, l.cx - a.x, l.cy - a.y, l.cx - b.x, l.cy - b.y, Math.hypot(l.cx - a.x, l.cy - a.y) + Math.hypot(b.x - l.cx, b.y - l.cy))
}

/* Takes the two worlds of a lane round the star at (sx, sy), `turn` radians from A to B. The arc stands out by up to `bend` / 2 of the chord, less the more it already curves round the star. */
export function layRound(l: Lay, a: End, b: End, sx: number, sy: number, turn: number, bend: number, low: number): void {
  ends(l, a, b, low)
  l.sx = sx
  l.sy = sy
  l.turn = turn
  l.bulge = (bend / 2) * Math.hypot(b.x - a.x, b.y - a.y) * Math.max(0, Math.cos(turn / 2))
  const ra = Math.hypot(a.x - sx, a.y - sy)
  const rb = Math.hypot(b.x - sx, b.y - sy)
  const outA = rb - ra + Math.PI * l.bulge
  const outB = rb - ra - Math.PI * l.bulge
  const uax = (a.x - sx) / Math.max(1e-6, ra)
  const uay = (a.y - sy) / Math.max(1e-6, ra)
  const ubx = (b.x - sx) / Math.max(1e-6, rb)
  const uby = (b.y - sy) / Math.max(1e-6, rb)
  lengths(l, outA * uax - ra * turn * uay, outA * uay + ra * turn * uax, -(outB * ubx - rb * turn * uby), -(outB * uby + rb * turn * ubx), Math.hypot(rb - ra, ((ra + rb) / 2) * turn) + 2 * l.bulge)
}

/* A shuttle's lane: up from behind A, across its face, to the right-hand end of its ring, `out` radii off. */
export function layDock(l: Lay, a: End, out: number, low: number): void {
  Object.assign(l.a, a)
  l.low = Math.min(low, out - ORBIT_ROOM)
  l.turn = Number.NaN
  l.outA = out
  l.bearA = 0
  l.dock = true
  l.roundA = nominalRound(a.r, l.low, out)
  l.mid = 0
  l.roundB = 0
  l.len = Math.max(1, l.roundA)
  l.takeA = 1
  l.takeB = 0
}

/* The winding a craft takes now: out of A its near half runs from left to right, as the globe turns, for up to one turn; into B the other way. */
export const windA = (l: Lay): number => Math.ceil((l.bearA - BEHIND) / TAU)
export const windB = (l: Lay): number => Math.floor((l.bearB - BEHIND) / TAU)

function push(w: Way, x: number, y: number, z: number, at: number): void {
  const n = w.n
  w.x[n] = x
  w.y[n] = y
  w.z[n] = z
  w.at[n] = at
  w.s[n] = n === 0 ? 0 : w.s[n - 1] + Math.hypot(x - w.x[n - 1], y - w.y[n - 1])
  w.len = w.s[n]
  w.n = n + 1
}

/* One round, from behind the world to where the arc begins (or back in): the turn slows as the craft climbs, so it leaves straight along the arc. */
function round(w: Way, e: End, low: number, out: number, turn: number, leaving: boolean, at: number): void {
  for (let k = 0; k <= ROUND; k++) {
    const q = leaving ? k / ROUND : 1 - k / ROUND
    const climb = q * q
    const rho = e.r * (low + (out - low) * climb)
    const th = BEHIND + turn * (1 - (1 - q) * (1 - q))
    const flat = ORBIT_FLAT + (1 - ORBIT_FLAT) * smoothstep(climb)
    push(w, e.x + rho * Math.cos(th), e.y + rho * Math.sin(th) * flat, Math.sin(th) * (1 - climb), at)
  }
}

/* Lays the way of a craft with these windings, passing a pair's other star on the `outside` or not. */
export function layWay(w: Way, l: Lay, wa: number, wb: number, outside: boolean): Way {
  w.n = 0
  if (l.a.r > 0) {
    round(w, l.a, l.low, l.outA, l.bearA - BEHIND - TAU * wa, true, 0)
  } else {
    push(w, l.a.x, l.a.y, 1, -1)
  }
  w.endA = w.len
  w.startB = w.len
  if (l.dock) {
    return w
  }
  const ax = l.a.x + l.a.r * l.outA * Math.cos(l.bearA)
  const ay = l.a.y + l.a.r * l.outA * Math.sin(l.bearA)
  const bx = l.b.x + l.b.r * l.outB * Math.cos(l.bearB)
  const by = l.b.y + l.b.r * l.outB * Math.sin(l.bearB)
  const hop = !Number.isNaN(l.turn)
  if (hop) {
    aimArc(l, outside)
  }
  for (let k = 1; k < MID; k++) {
    const t = k / MID
    const v = 1 - t
    if (!hop) {
      push(w, v * v * ax + 2 * v * t * l.cx + t * t * bx, v * v * ay + 2 * v * t * l.cy + t * t * by, 1, -1)
    } else {
      sweep(l, t, swept)
      push(w, swept.x, swept.y, 1, -1)
    }
  }
  if (l.b.r > 0) {
    const first = w.n
    round(w, l.b, l.low, l.outB, l.bearB - BEHIND - TAU * wb, false, 1)
    w.startB = w.s[first]
  } else {
    push(w, bx, by, 1, -1)
    w.startB = w.len
  }
  return w
}

/* The pixels along way `w` at share `u` of the trip from A to B. Each part takes its own share of the trip, so a craft stays at its share of its part whatever the sizes drawn; with `slow` each round takes at least SLOW_SHARE, so a real trip is seen to leave and to arrive. */
export function alongAt(w: Way, l: Lay, u: number, slow: boolean): number {
  let a = slow && l.takeA > 0 ? Math.max(l.takeA, SLOW_SHARE) : l.takeA
  let b = slow && l.takeB > 0 ? Math.max(l.takeB, SLOW_SHARE) : l.takeB
  const over = Math.max(1, a + b)
  a /= over
  b /= over
  if (u < a) {
    return (w.endA * u) / a
  }
  if (u > 1 - b) {
    return w.startB + ((w.len - w.startB) * (u - 1 + b)) / b
  }
  const mid = 1 - a - b
  return mid <= 0 ? w.endA : w.endA + ((w.startB - w.endA) * (u - a)) / mid
}

function heading(w: Way, k: number): number {
  const i = Math.min(w.n - 2, Math.max(0, k))
  return Math.atan2(w.y[i + 1] - w.y[i], w.x[i + 1] - w.x[i])
}

/* The last point at or before `s` pixels along the way. */
function pieceAt(w: Way, s: number): number {
  let lo = 0
  let hi = w.n - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (w.s[m] <= s) {
      lo = m
    } else {
      hi = m
    }
  }
  return lo
}

const shareOf = (w: Way, lo: number, s: number): number => {
  const span = w.s[Math.min(w.n - 1, lo + 1)] - w.s[lo]
  return span > 0 ? (s - w.s[lo]) / span : 0
}

/* The place `d` pixels along the way, into all of `out` but its heading. Returns the piece it is on. */
export function placeAt(w: Way, d: number, out: Spot): number {
  const s = Math.min(w.len, Math.max(0, d))
  const lo = pieceAt(w, s)
  const hi = Math.min(w.n - 1, lo + 1)
  const f = shareOf(w, lo, s)
  out.x = w.x[lo] + (w.x[hi] - w.x[lo]) * f
  out.y = w.y[lo] + (w.y[hi] - w.y[lo]) * f
  out.z = w.z[lo] + (w.z[hi] - w.z[lo]) * f
  out.at = w.at[lo] === w.at[hi] ? w.at[lo] : -1
  return lo
}

/* The spot `d` pixels along the way, its heading eased from one piece to the next. */
export function spotAt(w: Way, d: number, out: Spot): Spot {
  const lo = placeAt(w, d, out)
  const f = shareOf(w, lo, Math.min(w.len, Math.max(0, d)))
  const here = heading(w, lo)
  const next = heading(w, f < 0.5 ? lo - 1 : lo + 1)
  const turn = Math.atan2(Math.sin(next - here), Math.cos(next - here))
  out.a = here + turn * Math.abs(f - 0.5)
  return out
}

/* The way's right-hand side `d` pixels along it, judged over `reach` pixels each way, into `out`: of length 1 on a straight run, less in a bend and none where the way doubles back, so a craft that keeps to the right crosses over there without a step. */
export function sideOf(w: Way, d: number, reach: number, out: { x: number; y: number }): void {
  const back = Math.min(w.len, Math.max(0, d - reach))
  const on = Math.min(w.len, Math.max(0, d + reach))
  const i = pieceAt(w, back)
  const j = pieceAt(w, on)
  const p = Math.min(w.n - 1, i + 1)
  const q = Math.min(w.n - 1, j + 1)
  const f = shareOf(w, i, back)
  const g = shareOf(w, j, on)
  const over = Math.max(1e-6, 2 * reach)
  out.x = -(w.y[j] + (w.y[q] - w.y[j]) * g - w.y[i] - (w.y[p] - w.y[i]) * f) / over
  out.y = (w.x[j] + (w.x[q] - w.x[j]) * g - w.x[i] - (w.x[p] - w.x[i]) * f) / over
}
