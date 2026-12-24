import type { RingSpec } from '../surface/rings'
import { RING_STEPS } from './ring.constants'
import { ringLookOf } from './ringLook'
import { COVER_ROOM_PX, FACE_FROM_PX } from './sceneTraffic.constants'
import type { Clip } from './ships/shipSprite'
import { smallRingReach } from './smallRing'
import { RING_CLEAR_PX, RING_DENSITY, RING_FROM_PX, RING_MIN_COS, RING_WIDTH_PX } from './smallWorld.constants'

/* The discs of the system being drawn, as drawn, that craft go behind (LB-141): its star or stars, its worlds with the near half of their rings (the upper one, as smallRing paints it), and their moons. A craft before the world it is at passes over its face and its ring; every other disc and ring hides it. */

interface Disc {
  x: number
  y: number
  r: number
  /* Its ring as drawn: how flat it is seen, its edges in px and how dense it is from one to the other; none with `outer` 0. */
  flat: number
  inner: number
  outer: number
  density: Float32Array | null
}

/* What of the discs bears on something drawn, for the pointer: those that hide it where they lie over it, and the one it passes before. */
export interface Cover {
  hide: readonly Round[]
  before: Round | null
}

interface Round {
  x: number
  y: number
  r: number
}

const CLEAR: Cover = { hide: [], before: null }
const discs: Disc[] = []
let count = 0
let open = -1
let before = -1
/* Each ring's density, asked for once. */
const densities = new WeakMap<RingSpec, Float32Array>()

export function clearDiscs(): void {
  count = 0
  open = -1
  before = -1
}

export function addDisc(x: number, y: number, r: number): number {
  const d = (discs[count] ??= { x: 0, y: 0, r: 0, flat: 1, inner: 0, outer: 0, density: null })
  d.x = Math.round(x)
  d.y = Math.round(y)
  d.r = r
  d.outer = 0
  d.density = null
  return count++
}

/* Gives a disc its world's ring, where the ring is drawn at all. */
export function addRing(disc: number, ring: RingSpec): void {
  const d = discs[disc]
  if (d.r < RING_FROM_PX) {
    return
  }
  d.flat = Math.max(RING_MIN_COS, Math.cos(ring.tilt))
  d.outer = smallRingReach(ring, d.r)
  d.inner = Math.min(d.outer - RING_WIDTH_PX, Math.max(d.r + RING_CLEAR_PX, ring.inner * d.r))
  let density = densities.get(ring)
  if (density === undefined) {
    density = ringLookOf(ring).density
    densities.set(ring, density)
  }
  d.density = density
}

/* The disc a craft may pass over from now on, -1 for none: the one it is at, when it is before it. A small world keeps its whole disc, and a pixel round it; a craft before it passes over its ring all the same. */
export function passOver(disc: number): boolean {
  before = disc
  open = disc >= 0 && discs[disc].r >= FACE_FROM_PX ? disc : -1
  return open >= 0
}

/* A disc under FACE_FROM_PX keeps a pixel round it. */
const keptOf = (d: Disc): number => (d.r < FACE_FROM_PX ? d.r + 1 : d.r)

/* The cover of something `len` long that is drawn at (x, y) now, after passOver. */
export function coverAt(x: number, y: number, len: number): Cover {
  const hide: Round[] = []
  let over: Round | null = null
  for (let k = 0; k < count; k++) {
    const d = discs[k]
    const r = keptOf(d)
    if (Math.hypot(d.x - x, d.y - y) >= r + len / 2 + COVER_ROOM_PX) {
      continue
    }
    if (k === open) {
      over = { x: d.x, y: d.y, r }
    } else {
      hide.push({ x: d.x, y: d.y, r })
    }
  }
  return hide.length === 0 && over === null ? CLEAR : { hide, before: over }
}

function onRing(d: Disc, dx: number, dy: number): boolean {
  if (d.density === null || dy >= 0) {
    return false
  }
  const up = dy / d.flat
  const square = dx * dx + up * up
  if (square < d.inner * d.inner || square > d.outer * d.outer) {
    return false
  }
  const across = Math.sqrt(square)
  return d.density[Math.round(((across - d.inner) / (d.outer - d.inner)) * (RING_STEPS - 1))] > RING_DENSITY
}

/* Whether a pixel lies on a disc or a ring craft go behind. */
export const onDisc: Clip = (px, py) => {
  for (let k = 0; k < count; k++) {
    const d = discs[k]
    const dx = px + 0.5 - d.x
    const dy = py + 0.5 - d.y
    const r = keptOf(d)
    if ((k !== open && dx * dx + dy * dy < r * r) || (k !== before && onRing(d, dx, dy))) {
      return true
    }
  }
  return false
}
