import { hash, type RGB } from '../../../base/math'
import { stuffOf } from '../../../land/near/figure/stuff'
import { FOOT, LEG, PLAIN } from '../../../village/folk/folk.constants'
import { dyed, type Clothes } from '../../../village/folk/near/clothes'
import type { Dyes } from '../../look/yard/inks'
import { WHITE } from '../../look/yard/inks'
import type { Spot } from '../../plans/plan'
import { Dweller } from './dweller'
import { FRAMES, type RoomName } from '../rooms.constants'
import { FIRST, HAIRS, LAMPS, LIT_AT, MANY, PACE, PASSES, POSTS, SKIN } from './folk.constants'

/* So many of the places are for everybody. */
const WORK = LIT_AT.living

export const roomAt = (x: number): RoomName => (x < FRAMES.well.left ? 'living' : x > FRAMES.bridge.left ? 'bridge' : 'well')

const shade = (c: RGB, k = 0.7): RGB => [c[0] * k, c[1] * k, c[2] * (k + 0.06)]

/* No two of them look the same, and all wear something in the colour of their people. */
function clothes(n: number, salt: number, dyes: Dyes): Clothes {
  const coats: readonly RGB[] = [dyes.fill, WHITE[2], dyes.pale, dyes.mid, PLAIN[(salt + n) % PLAIN.length], WHITE[1]]
  const coat = coats[n % coats.length]
  const skin = SKIN[(salt + n) & 3]
  const hair = n === 3 ? shade(dyes.fill, 0.85) : HAIRS[(salt + n) % HAIRS.length]
  const legs = n % 2 === 0 ? LEG : ([84, 92, 118] as const satisfies RGB)
  return { coat: dyed(coat, shade(coat)), belt: stuffOf([dyes.deep, dyes.mid, dyes.fill, dyes.pale, dyes.pale]), skin: dyed(skin, shade(skin, 0.78)), hair: dyed(hair, shade(hair)), legs: dyed([...legs], shade([...legs])), feet: dyed(FOOT, shade(FOOT)), cap: dyed(coat, shade(coat)) }
}

/* All who live in the rooms. A place is given to one at a time, so no two ever do the same. */
export class Dwellers {
  readonly all: readonly Dweller[]
  /* The living room is shut on them: nobody goes there. */
  sealed = false
  private n = 0

  constructor(dyes: Dyes, private readonly salt: number, private readonly calm = false) {
    this.all = Array.from({ length: MANY }, (_, k) => new Dweller(k, clothes(k, salt, dyes), hash(k, salt + 3) < 0.4, FIRST[k], salt + 11))
  }

  /* `him`: his middle while he is in there with them. */
  step(dt: number, him: Spot | null): void {
    for (const q of this.all) {
      if (q.done && q.led === null) {
        this.frees(q)
      }
      q.step(this.calm && !this.sealed ? dt * PACE.calm : dt, him, this.meets(q))
    }
  }

  /* He is on his way into the room that is shut, or at something in it. */
  toLiving = (q: Dweller): boolean => roomAt(POSTS[q.at].x) === 'living'

  /* Whoever was in there is elsewhere now. */
  leaves(): void {
    this.sealed = true
    for (const q of this.all) {
      if (this.toLiving(q) || roomAt(q.x) === 'living') {
        q.put(this.free(q))
      }
    }
  }

  /* On to something else. */
  frees(q: Dweller): void {
    q.sends(this.free(q))
  }

  /* Who comes by one, or stands where he wants to pass. */
  private meets(q: Dweller): Dweller | null {
    let best: Dweller | null = null
    let least: number = PASSES.near
    for (const o of this.all) {
      const d = Math.abs(o.x - q.x)
      if (o !== q && o.awake && d < least && Math.abs(o.y - q.y) < 12 && !(o.there && q.there)) {
        best = o
        least = d
      }
    }
    return best
  }

  /* The lamps of a room went out over them. */
  looksUp(room: RoomName): void {
    for (const q of this.all) {
      if (q.awake && roomAt(q.x) === room) {
        q.ups = LAMPS.upS
      }
    }
  }

  /* The nearest who can leave what he is at goes to a place. */
  sendsTo(post: number): Dweller | null {
    if (this.sealed && roomAt(POSTS[post].x) === 'living') {
      return null
    }
    let best: Dweller | null = null
    let least = Infinity
    for (const q of this.all) {
      const d = Math.abs(q.x - POSTS[post].x) + (q.act === 'play' ? 60 : 0)
      if (q.awake && q.led === null && q.eats <= 0 && q.shows <= 0 && POSTS[q.at].act !== 'light' && d < least) {
        best = q
        least = d
      }
    }
    best?.sends(post)
    return best
  }

  /* A place nobody is at or on his way to, and not the one he comes from. */
  private free(q: Dweller): number {
    const from = Math.floor(hash(++this.n, this.salt) * WORK)
    for (let k = 0; k < WORK; k++) {
      const at = (from + k) % WORK
      if ((!this.sealed || roomAt(POSTS[at].x) !== 'living') && POSTS[at].act !== POSTS[q.at].act && this.all.every((o) => o.at !== at)) {
        return at
      }
    }
    if (!this.sealed || !this.toLiving(q)) {
      return q.at
    }
    /* Another at the same, elsewhere. */
    for (let at = 0; at < WORK; at++) {
      if (roomAt(POSTS[at].x) !== 'living' && this.all.every((o) => o.at !== at)) {
        return at
      }
    }
    return q.at
  }

  /* Who is so near a place, awake. */
  near(m: Spot, r: number): Dweller | null {
    let best: Dweller | null = null
    let least = r
    for (const q of this.all) {
      const d = Math.hypot(q.x + q.aside - m.x, q.y - 9 - m.y)
      if (q.awake && d < least) {
        best = q
        least = d
      }
    }
    return best
  }

  /* Something was done that is a joy to all who are near. */
  cheer(at: Spot, r: number): void {
    for (const q of this.all) {
      if (q.awake && Math.abs(q.x - at.x) < r) {
        q.hops = 1.1
      }
    }
  }
}
