import { clamp, turnTo, type RGB } from '../base/math'
import type { Need } from '../flight/needs'
import { NEARBY } from '../flight/point/pointing.constants'
import type { Sockets } from '../grow/sockets'
import type { Model } from './holo/models'

/* One thing the glass can tell of: where it is in the picture of the ground, how far it reaches, and what it is made of. */
export interface Sight {
  id: string
  x: number
  y: number
  rx: number
  ry: number
  model: Model
  seed: number
  c: RGB
  word: string
  /* The gauge it would fill. */
  use?: Need
  /* A stretch of water or green, taken only where nothing stands. */
  wide?: boolean
  /* The pointer lies on the body this is the near side of. */
  meant?: boolean
  /* Whether a place about its middle belongs to it. */
  cover?(dx: number, dy: number): boolean
  /* It has told all after so many seconds, where that is sooner than elsewhere; and the rounds of its world take the place of its drawing then. */
  part?: number
  rounds?: boolean
  /* The upper edge of the disc it lies on, which its drawing stands clear of. */
  top?: number
  /* What this part of her still needs to grow. */
  sockets?: Sockets
  /* The middle of the old ship it is a part of. */
  of?: { x: number; y: number }
}

/* Where he looks from and which way; `aim` is the place the pointer lies on, null when he looks where he goes. */
export interface Look {
  x: number
  y: number
  dir: number
  aim: { x: number; y: number } | null
  reach: number
}

/* How little he must turn to see it with his own eyes. */
const TURNS = 0.6
/* What he looks at stays in the glass a little longer than its edge. */
const STAYS = { more: 10, else: 5, on: 4, along: 14 } as const

/* How far he would have to turn for it, and how far off its near side is. */
function along(l: Look, dir: number, s: Sight): { off: number; far: number } {
  const d = Math.hypot(s.x - l.x, s.y - l.y) || 1
  const r = (s.rx + s.ry) / 2
  return { off: Math.max(0, Math.abs(turnTo(dir, Math.atan2(s.y - l.y, s.x - l.x))) - Math.asin(clamp(r / d)) * 0.8), far: Math.max(0, d - r) }
}

/* How well the pointer lies on it: less is better, null is not at all. */
function under(aim: { x: number; y: number }, s: Sight, held: boolean): number | null {
  const r = (s.rx + s.ry) / 2
  const e = Math.hypot((s.x - aim.x) / s.rx, (s.y - aim.y) / s.ry) * r
  const more = s.wide === true ? 0 : held ? STAYS.more : STAYS.else
  return e > r + more ? null : (s.wide === true ? 500 : 0) + e - (held ? STAYS.on : 0) + Math.max(s.rx, s.ry) * 0.2
}

function least(all: readonly Sight[], score: (s: Sight) => number | null): Sight | null {
  let best = Infinity
  let out: Sight | null = null
  for (const s of all) {
    const k = score(s)
    if (k !== null && k < best) {
      best = k
      out = s
    }
  }
  return out
}

/* So far the pointer lies from it, null where it is not meant. */
function beside(aim: { x: number; y: number }, s: Sight): number | null {
  const d = s.meant === true ? 0 : Math.hypot(s.x - aim.x, s.y - aim.y) - (s.rx + s.ry) / 2
  return d > NEARBY.reads ? null : d + (s.wide === true ? NEARBY.reads : 0)
}

/* The one thing the glass takes: what the pointer lies on, else the nearest to it, and never what only lies on the way there. Without a pointer the nearest in the way he looks. `held` is the one it has. */
export function pick(l: Look, all: readonly Sight[], held: string): Sight | null {
  const { aim } = l
  if (aim !== null) {
    return least(all, (s) => under(aim, s, s.id === held)) ?? least(all, (s) => beside(aim, s))
  }
  return least(all, (s) => {
    const { off, far } = along(l, l.dir, s)
    return off > TURNS ? null : far + off * 80 + (s.wide === true ? 26 : 0) - (s.id === held ? STAYS.along : 0)
  })
}
