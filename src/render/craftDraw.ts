import type { Framebuffer } from './framebuffer'
import { smoothstep } from './flight'
import { onDisc, passOver } from './craftDiscs'
import { placeAt, sideOf, spotAt, type Lay, type Spot, type Way } from './craftWay'
import { DART_INKS, DART_NOTCH, FACE_FROM_PX, FACE_FULL_PX, KEEP_RIGHT, SPECK_INKS, SPECK_STEPS, TRAIL_INKS, TRAIL_PX } from './sceneTraffic.constants'
import type { Family } from './ships/family'
import { drawShip, type ShipPose } from './ships/shipSprite'
import { DART_PX, SPECK_PX, TURNS, TYPED_FROM } from './ships/ships.constants'

/* One craft on the screen (LB-141): a speck, then a dart, then its people's ship as it is drawn longer, with a trail behind it along its way. */

export interface Craft {
  purpose: number
  family: Family
  len: number
  /* The bearing of its star, and how hard its engines burn (0 to 1). */
  light: number
  burn: number
}

/* Where a craft was drawn: its middle, its length and whether a world hides it. */
export interface Drawn {
  x: number
  y: number
  len: number
  hidden: boolean
}

/* The berth a craft sets out from beside its way, at the end of the round at A, instead of from behind that world: how far off the way it lies, the pixels in which the craft comes over to the way the share of its size it has there and how far its slip has come in beside the first, 0 to 1. */
export interface Berth {
  x: number
  y: number
  over: number
  share: number
  slip: number
}

const TURN = (2 * Math.PI) / TURNS
const off = { x: 0, y: 0 }
const spot: Spot = { x: 0, y: 0, z: 0, at: -1, a: 0 }
const normal = { x: 0, y: 0 }
const pose: ShipPose = { x: 0, y: 0, heading: 0, len: 0, burn: 0, light: 0, over: false }

/* One pixel of a craft, off every disc but the one it passes over. */
export function putCraftPixel(fb: Framebuffer, fx: number, fy: number, ink: number): number {
  const x = Math.floor(fx)
  const y = Math.floor(fy)
  if (x < 0 || y < 0 || x >= fb.width || y >= fb.height || onDisc(x, y)) {
    return 0
  }
  fb.set(x, y, ink)
  return 1
}

function drawDart(fb: Framebuffer, x: number, y: number, a: number, len: number): number {
  const hx = Math.cos(a)
  const hy = Math.sin(a)
  const px = Math.min(DART_PX, len)
  let n = 0
  for (let j = -DART_PX; j <= DART_PX; j++) {
    for (let i = -DART_PX; i <= DART_PX; i++) {
      const back = (px - 1) / 2 - i * hx - j * hy
      const side = Math.abs(j * hx - i * hy)
      if (back >= -0.5 && back < px - 0.5 && side <= back + 0.5 && back - side <= DART_NOTCH) {
        n += putCraftPixel(fb, x + i, y + j, back + side < 1.2 ? DART_INKS[0] : DART_INKS[1])
      }
    }
  }
  return n
}

/* A craft with its middle at (x, y) heading `a`, off every disc but the one it passes over. */
export function drawCraft(fb: Framebuffer, c: Craft, x: number, y: number, a: number, over: boolean): number {
  const px = Math.floor(x)
  const py = Math.floor(y)
  if (c.len < SPECK_PX) {
    return c.len < SPECK_STEPS[0] ? 0 : putCraftPixel(fb, px, py, SPECK_INKS[c.len < SPECK_STEPS[1] ? 0 : c.len < SPECK_STEPS[2] ? 1 : 2])
  }
  if (c.len < TYPED_FROM) {
    return drawDart(fb, px, py, Math.round(a / TURN) * TURN, c.len)
  }
  pose.x = x
  pose.y = y
  pose.heading = a
  pose.len = c.len
  pose.burn = c.burn
  pose.light = c.light
  pose.over = over
  return drawShip(fb, c.family, c.purpose, pose, onDisc)
}

export function trailPx(len: number, most = TRAIL_PX): number {
  return len < SPECK_PX ? 0 : Math.round(most * Math.sqrt(len / DART_PX))
}

/* How far behind a craft's middle its trail begins. */
export function sternPx(len: number): number {
  return len / 2 + (len < TYPED_FROM ? 0 : 1 + len / 7)
}

export function drawTrailPixel(fb: Framebuffer, x: number, y: number, share: number): number {
  return putCraftPixel(fb, x, y, TRAIL_INKS[Math.min(TRAIL_INKS.length - 1, Math.floor(share * TRAIL_INKS.length))])
}

/* What is left of a craft before the face of a world of radius `r`: nothing while the world is too small to pass over. `z` is how far before it the craft is, 0 at the limb and 1 at the middle. */
function faceShare(r: number, z: number): number {
  return 1 - (1 - smoothstep((r - FACE_FROM_PX) / (FACE_FULL_PX - FACE_FROM_PX))) * smoothstep(z / 0.8)
}

/* A craft shrinks away at an end that cannot hide it: a point in space, or a world smaller than itself. */
function endShare(r: number, left: number, len: number): number {
  const hides = smoothstep((2 * r) / len - 1)
  return hides + (1 - hides) * smoothstep(left / (1.5 * len))
}

/* How far to the right of its way a craft `len` long flies at `d` pixels of `of`: none at its ends. */
function sideAt(back: boolean, len: number, d: number, of: number): number {
  return (back ? -KEEP_RIGHT : KEEP_RIGHT) * len * Math.max(0, Math.min(1, d / (2 * len), (of - d) / (2 * len)))
}

/* Where a craft `len` long stands `d` pixels along way `w`, for a mark that is no craft: into `out`. Returns the disc it passes over, -1 for none. */
export function faceSpot(w: Way, d: number, back: boolean, len: number, discs: readonly [number, number], out: Drawn): number {
  const { x, y, z, at } = spotAt(w, d, spot)
  const side = sideAt(back, len, d, w.len)
  const over = at >= 0 && z > 0 ? discs[at] : -1
  sideOf(w, d, len, normal)
  out.x = x + normal.x * side
  out.y = y + normal.y * side
  out.len = 1
  passOver(over)
  out.hidden = onDisc(Math.floor(out.x), Math.floor(out.y))
  passOver(-1)
  return over
}

/* How far off its way a craft flies at `d` pixels along it, `side` to the right and nearer its berth over there, into `off`. */
function offAt(w: Way, d: number, len: number, side: number, berth: Berth | null): void {
  sideOf(w, d, len, normal)
  const on = berth === null ? 1 : smoothstep((d - w.endA) / berth.over)
  off.x = normal.x * side * on + (berth === null ? 0 : berth.x * (1 - on))
  off.y = normal.y * side * on + (berth === null ? 0 : berth.y * (1 - on))
}

/* How far a craft on its way over from its berth turns from the way's heading `a`. */
function slantAt(w: Way, d: number, a: number, berth: Berth): number {
  const t = Math.min(1, Math.max(0, (d - w.endA) / berth.over))
  return Math.atan(((berth.x * Math.sin(a) - berth.y * Math.cos(a)) * 6 * t * (1 - t)) / berth.over)
}

/* Draws craft `c` at `d` pixels along way `w`, flying on to B or `back` to A; `discs` are the two worlds' discs. A craft with a `berth` sets out from there. Where it stood goes into `out`. A craft is left out only when its whole length and trail are off the screen. */
export function drawOnWay(fb: Framebuffer, w: Way, l: Lay, d: number, back: boolean, c: Craft, discs: readonly [number, number], out: Drawn, berth: Berth | null = null): number {
  spotAt(w, d, spot)
  const { x, y, z, at } = spot
  const a = spot.a + (berth === null ? 0 : slantAt(w, d, spot.a, berth))
  const full = c.len
  const from = berth === null ? 0 : w.endA
  c.len *= (berth === null ? endShare(l.a.r, d, full) : berth.share + (1 - berth.share) * smoothstep((d - from) / (1.5 * full))) * endShare(l.dock ? 0 : l.b.r, w.len - d, full)
  if (at >= 0 && z > 0) {
    c.len *= faceShare(at === 0 ? l.a.r : l.b.r, z)
  }
  const side = sideAt(back, full, d, w.len)
  offAt(w, d, full, side, berth)
  out.x = x + off.x
  out.y = y + off.y
  out.len = c.len
  out.hidden = true
  const reach = sternPx(full) + trailPx(full) + Math.hypot(off.x, off.y) + 2
  if (out.x < -reach || out.y < -reach || out.x > fb.width + reach || out.y > fb.height + reach) {
    c.len = full
    return 0
  }
  const trail = trailPx(c.len)
  let n = 0
  for (let k = trail - 1; k >= 0; k--) {
    const s = d + (back ? 1 : -1) * (sternPx(c.len) + k)
    if (s < from || s > w.len) {
      continue
    }
    placeAt(w, s, spot)
    passOver(spot.at >= 0 && spot.z > 0 ? discs[spot.at] : -1)
    offAt(w, s, full, side, berth)
    n += drawTrailPixel(fb, spot.x + off.x, spot.y + off.y, k / trail)
  }
  const over = passOver(at >= 0 && z > 0 ? discs[at] : -1)
  out.hidden = c.len < SPECK_STEPS[0] || onDisc(Math.floor(out.x), Math.floor(out.y))
  n += drawCraft(fb, c, out.x, out.y, back ? a + Math.PI : a, over)
  passOver(-1)
  c.len = full
  return n
}
