import { ARM } from '../../src/story/station/loads/carry.constants'
import { climb, fly, gone, hold, walk, type Body } from '../../src/story/station/walk/body'
import { pulledOff, springOf, type Spring } from '../../src/story/station/walk/leap'
import type { Solid } from '../../src/story/station/walk/solid'
import { BODY, WALK } from '../../src/story/station/walk/walk.constants'

const DT = 0.03
const POWERS = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1]
const LEANS = [-1.25, -0.9, -0.6, -0.3, -0.12, 0, 0.12, 0.3, 0.6, 0.9, 1.25]
/* What hand and key can do: aslant without the jets, and with them the way he goes. */
const LEAPS: readonly { s: Spring; push: number }[] = [
  ...LEANS.flatMap((lean) => POWERS.flatMap((p) => (lean === 0 ? [-1, 0, 1] : [0, Math.sign(lean)]).map((push) => ({ s: springOf(p, lean), push })))),
  ...[-1, 1].flatMap((side) => POWERS.map((power) => ({ s: pulledOff({ x: side, y: -0.4, power }), push: 0 }))),
]
/* What the keys alone can do: straight up or aslant, and either way in the air. */
export const BY_KEYS: typeof LEAPS = [-1, 0, 1].flatMap((side) => [0.1, 0.4, 0.7, 1].flatMap((p) => [-1, 0, 1].map((push) => ({ s: springOf(p, side), push }))))
/* So far apart are the places along a floor he is tried to leap from. */
const APART = 5

const keyOf = (x: number, y: number): number => (x + 4000) * 10000 + y + 4000
export interface Stand { x: number; y: number }

/* Every place his soles can be at, column by column. */
export function stands(on: Solid): Stand[] {
  const { box: { left, top, w, h } } = on.plan
  const out: Stand[] = []
  for (let x = left; x < left + w; x++) {
    for (let y = top; y < top + h; y++) {
      if ((on.hard(x - BODY.half, y) || on.hard(x + BODY.half, y)) && on.free(x, y) && !on.hard(x, y - BODY.middle)) {
        out.push({ x, y })
      }
    }
  }
  return out
}

/* On from where he is until he stands: null if he is out of reach of everything or hangs for ever. */
function comes(on: Solid, b: Body, push: number): Stand | null {
  for (let k = 0; k < 700 && !gone(on, b); k++) {
    if (b.mode === 'stand') {
      return b
    }
    if (b.mode === 'hold') {
      hold(on, b, 1, DT)
    } else if (b.mode === 'mast') {
      climb(on, b, -1, DT)
    } else {
      fly(on, b, push, DT)
    }
  }
  return null
}

const body = ({ x, y }: Stand, more: Partial<Body>): Body => ({ mode: 'stand', x, y, vx: 0, vy: 0, edge: NaN, side: 1, ...more })

/* A step or a little more along the ground, or down from its end. */
function strolls(on: Solid, from: Stand, way: number): Stand | null {
  const b = body(from, { vx: way * WALK.pace })
  for (let k = 0; k < 4 && b.mode === 'stand' && Math.abs(b.x - from.x) < 1; k++) {
    walk(on, b, way, DT)
  }
  return b.x === from.x ? null : comes(on, b, 0)
}

/* The places from which there is no way to his ship, by walking and by leaping. */
export function withoutWay(on: Solid, by = LEAPS): Stand[] {
  const { dock } = on.plan
  const all = stands(on)
  const known = new Map(all.map((p) => [keyOf(p.x, p.y), p]))
  const home = new Set<Stand>()
  const placeAt = (p: Stand | null): Stand | undefined => {
    for (const d of p === null ? [] : [0, 1, -1]) {
      const at = known.get(keyOf(Math.round(p!.x) + d, Math.round(p!.y)))
      if (at !== undefined) {
        return at
      }
    }
    return undefined
  }
  const walks = new Map(all.map((p) => [p, [-1, 1].map((way) => placeAt(strolls(on, p, way))).filter((q) => q !== undefined)]))
  const spreads = (): boolean => {
    const was = home.size
    for (let n = -1; n !== home.size;) {
      n = home.size
      all.filter((p) => !home.has(p) && walks.get(p)!.some((q) => home.has(q))).forEach((p) => home.add(p))
    }
    return home.size > was
  }
  all.filter((p) => Math.abs(p.x - dock.x) < ARM.ship + 14 && Math.abs(p.y - BODY.middle - dock.y) < 60).forEach((p) => home.add(p))
  spreads()
  const tried = new Map<Stand, Stand[]>()
  const leaps = (p: Stand): boolean => {
    const was = tried.get(p)
    if (was !== undefined) {
      return was.some((q) => home.has(q))
    }
    const ends = new Set<Stand>()
    for (const { s, push } of by) {
      const q = placeAt(comes(on, body(p, { mode: 'air', ...s }), push))
      if (q !== undefined && home.has(q)) {
        return true
      }
      if (q !== undefined) {
        ends.add(q)
      }
    }
    tried.set(p, [...ends])
    return false
  }
  /* A few places of each floor first; then the narrow ones, that no fifth column meets. */
  for (const apart of [APART, 1]) {
    for (let more = true; more;) {
      more = false
      for (const p of all) {
        if (!home.has(p) && p.x % apart === 0 && leaps(p)) {
          home.add(p)
          more = spreads() || true
        }
      }
    }
  }
  return all.filter((p) => !home.has(p))
}

/* Some leap from there takes him out of reach of everything, and so the hook comes for him. */
export const canBeLost = (on: Solid, from: Stand): boolean => LEAPS.some(({ s, push }) => {
  const b = body(from, { mode: 'air', ...s })
  comes(on, b, push)
  return gone(on, b)
})
