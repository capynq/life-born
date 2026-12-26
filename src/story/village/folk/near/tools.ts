import { mix, type RGB } from '../../../base/math'
import type { Place, Puppet } from '../../../land/near/figure/puppet'
import type { Stuff } from '../../../land/near/figure/stuff'
import { HAFT, HEART, LEAF, LEATHER, PAIL, STRAWS, WET_INK } from '../../roles/roles.constants'
import type { Person } from '../person'
import { dyed, type Clothes } from './clothes'
import type { Stance } from './stance'
import { BASKET, BRIM, BUILT, HAMMER, PAILS, WORN, WROUGHT } from './villager.constants'

/* Whose tools they are: his own places, to his left, up and ahead, upright and as he bends; which way he looks in the picture, and how much along it. */
export interface Body {
  readonly way: number
  readonly along: number
  at(l: number, u: number, f: number): Place
  over(l: number, u: number, f: number): Place
}

const both = ([light, dark]: readonly RGB[]): Stuff => dyed(light, dark)
const WOOD = dyed(HAFT, [HAFT[0] * 0.62, HAFT[1] * 0.6, HAFT[2] * 0.66])
const HIDE = both(LEATHER)
const STAVES = both(PAIL)
const WET = both(WET_INK)
const STRAW = both(STRAWS)
const GREEN = both(LEAF)
const GOLD = dyed(HEART, [232, 176, 70])

/* His craft is seen on him: he has nothing else in his hands. */
export const wields = (q: Person): Person['role'] => (q.load !== null || q.fallen > 0 || (q.role !== 'gardener' && (q.does === 'sit' || q.bears !== null)) ? null : q.role)

/* The haft of a hammer in the picture: where he holds it, and which way it goes. */
export function hammerOf({ does }: Person, { up }: Stance, way: number): { hx: number; hu: number; cx: number; cu: number } {
  const works = does === 'strike'
  const a = works ? 0.35 - up * 2 : -1.45
  return { hx: way * (works ? 3 : 4.6), hu: works ? 6.4 : 3.6, cx: way * Math.cos(a), cu: -Math.sin(a) }
}

/* A leather apron, and a hammer as long as his arm. */
function smith(k: Puppet, q: Person, s: Stance, body: Body): void {
  const { hx, hu, cx, cu } = hammerOf(q, s, body.way)
  k.limb(body.over(0, BUILT.shoulder - 1.4, 0.75), body.over(0, BUILT.hip, 0.7), 1.1, 1.45, HIDE)
  k.limb(body.over(0, BUILT.hip, 0.7), body.at(0, 1.9, 0.75 + s.bend * 0.4), 1.45, 1.4, HIDE)
  const at = (far: number, aside: number): Place => ({ x: hx + cx * far + cu * aside, u: hu + cu * far - cx * aside, d: HAMMER.d })
  k.limb(at(q.does === 'strike' ? -1 : HAMMER.from, 0), at(HAMMER.to, 0), 0.34, 0.38, WOOD)
  k.limb(at(HAMMER.to, -HAMMER.half), at(HAMMER.to, HAMMER.half), HAMMER.r, HAMMER.r, WROUGHT)
  for (const end of [-1, 1]) {
    k.ball(at(HAMMER.to, end * (HAMMER.half + 0.55)), HAMMER.r * 0.82, 1, WORN)
  }
}

/* A bucket hanging from (x, u), full to the brim; `tips` it leans over to `way` and runs out. */
function pail(k: Puppet, { x, u, d }: Place, way: number, tips: number): void {
  const a = tips * 1.15
  const at = (across: number, down: number): Place => ({ x: x + way * (Math.cos(a) * across - Math.sin(a) * down), u: u - Math.cos(a) * down - Math.sin(a) * across, d })
  k.limb(at(0, 0), at(0, PAILS.high), PAILS.r, PAILS.r * 0.78, STAVES)
  k.limb(at(-PAILS.r * 0.7, PAILS.high * 0.45), at(PAILS.r * 0.7, PAILS.high * 0.45), 0.24, 0.24, WOOD)
  k.ball({ ...at(0, -0.4), d: d + 0.5 }, PAILS.r + 0.12, 0.42, STAVES)
  k.ball({ ...at(0, -0.85), d: d + 1.5 }, PAILS.r - 0.4, 0.34, WET)
  if (tips > 0.5) {
    const lip = at(PAILS.r + 0.2, -0.5)
    k.limb(lip, { x: lip.x + way * 0.9, u: 0.1, d: lip.d }, 0.55 * tips, 0.8 * tips, WET)
  }
}

/* A yoke across both shoulders with a full bucket at each end. */
function carrier(k: Puppet, s: Stance, body: Body): void {
  const { way, along } = body
  const mid = body.over(0, BUILT.shoulder + 0.35, -0.5)
  const swing = Math.sin(s.phase * Math.PI * 2) * s.going * 0.4
  for (const side of [-1, 1]) {
    const tips = side === way ? s.pours : 0
    const deep = side * along * -PAILS.deep
    const end = { x: side * PAILS.out, u: mid.u - 0.7 - tips * 0.8, d: mid.d + deep }
    k.limb({ x: side * 2.4, u: mid.u + 0.1, d: mid.d + deep * 0.3 }, end, 0.52, 0.38, WOOD)
    k.limb({ ...mid, x: 0 }, { x: side * 2.4, u: mid.u + 0.1, d: mid.d + deep * 0.3 }, 0.52, 0.52, WOOD)
    const top = { x: end.x + swing, u: PAILS.top + side * swing * 0.4 - tips, d: end.d }
    for (const half of [-1, 1]) {
      k.limb(end, { x: top.x + half * PAILS.r * 0.85, u: top.u + 0.3, d: top.d }, 0.14, 0.14, WOOD)
    }
    pail(k, top, way, tips)
  }
}

/* A flower as large as a hand. */
export function bloom(k: Puppet, { x, u, d }: Place, r: number, petals: Stuff, heart: Stuff = GOLD): void {
  for (let n = 0; n < 5; n++) {
    const a = n * 1.2566 + 0.3
    k.ball({ x: x + Math.sin(a) * r, u: u + Math.cos(a) * r, d }, r * 0.72, 1, petals)
  }
  k.ball({ x, u, d: d + r * 0.5 }, r * 0.55, 1, heart)
}

/* A wide straw hat with a flower on it, and a basket full of green, which stands beside him while he plants. */
function gardener(k: Puppet, q: Person, s: Stance, body: Body, dye: Stuff): void {
  const { way } = body
  const brim = body.over(0, BUILT.head + 0.9, 0.2)
  k.ball(brim, BRIM.r, 0.2, STRAW)
  k.limb({ ...brim, u: brim.u + 0.2 }, { ...brim, u: brim.u + 1.7 }, BRIM.crown, BRIM.crown * 0.72, STRAW)
  k.limb({ x: brim.x - 1.7, u: brim.u + 0.55, d: brim.d + 0.9 }, { x: brim.x + 1.7, u: brim.u + 0.55, d: brim.d + 0.9 }, 0.4, 0.4, dye)
  bloom(k, { x: brim.x + way * 2.3, u: brim.u + 1.2, d: brim.d + 2 }, BRIM.flower, dye)
  if (q.bears !== null || q.does === 'sit') {
    return
  }
  const at = { x: -way * BASKET.out, u: mix(BASKET.up, 1.3, Math.min(1, s.bend * 1.4)), d: 1.2 }
  k.limb({ ...at, x: at.x - BASKET.half }, { ...at, x: at.x + BASKET.half }, BASKET.r, BASKET.r, STRAW, (x, u) => ((Math.floor(x * 4 + 9) + Math.floor(u * 4 + 9)) & 1) === 0 ? null : WOOD, 0.85)
  k.limb({ x: at.x - BASKET.half * 1.9, u: at.u + 1.1, d: at.d + 0.5 }, { x: at.x + BASKET.half * 1.9, u: at.u + 1.1, d: at.d + 0.5 }, 0.36, 0.36, STRAW)
  const top = { x: at.x, u: at.u + 3.6, d: at.d }
  for (const side of [-1, 1]) {
    k.limb({ x: at.x + side * BASKET.half * 1.8, u: at.u + 1.1, d: at.d }, { ...top, x: top.x + side * 0.6 }, 0.2, 0.2, WOOD)
    k.limb({ x: at.x + side * 0.9, u: at.u + 1.2, d: at.d }, { x: at.x + side * 1.7, u: at.u + 2.5, d: at.d + 0.2 }, 0.65, 0.3, GREEN)
  }
  k.limb({ x: at.x, u: at.u + 1.2, d: at.d }, { x: at.x + 0.2, u: at.u + 2.7, d: at.d }, 0.7, 0.35, GREEN)
}

/* The tools of his craft, whenever he has nothing else in his hands. */
export function wieldTools(k: Puppet, q: Person, s: Stance, body: Body, { coat }: Clothes): void {
  const role = wields(q)
  if (role === 'smith') {
    smith(k, q, s, body)
  } else if (role === 'carrier') {
    carrier(k, s, body)
  } else if (role === 'gardener') {
    gardener(k, q, s, body, coat)
  }
}

/* Where a hand holds them; null where it is free. `fore`: the arm on the side he looks to. */
export function gripOf(q: Person, s: Stance, body: Body, side: number, fore: boolean): Place | null {
  const role = wields(q)
  if (role === 'smith') {
    const { hx, hu, cx, cu } = hammerOf(q, s, body.way)
    const works = q.does === 'strike'
    const far = works ? (fore ? 1.6 : -0.4) : 2.6
    return works || fore ? { x: hx + cx * far, u: hu + cu * far, d: HAMMER.d + 0.3 } : null
  }
  if (role === 'carrier') {
    const { x, u, d } = body.over(side * 0.8, BUILT.shoulder + 0.4, 0.6)
    return { x: x + (Math.sign(x) || side) * 1.9, u, d }
  }
  return role === 'gardener' && !fore && s.bend < 0.3 && q.does !== 'sit' && q.bears === null ? { x: -body.way * BASKET.out, u: BASKET.up + 3.6, d: 1.4 } : null
}
