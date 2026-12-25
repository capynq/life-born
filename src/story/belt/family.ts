import { hash, TAU } from '../base/math'
import { pace, type Rock, type StorySystem } from '../system/storySystem'
import { FAMILY, LODES, OWN, RIMS } from './belt.constants'
import { lineOf, type Spot } from './look/lodeLine'
import type { Vein } from './look/relief'
import { rimAt, widest, type Form } from './look/rim'
import { slabOf, type Slab } from './look/slab'
import { Outline } from './look/shape'

/* A lump of ore in the ground of a great rock, in cells of that ground. */
export interface Lode {
  x: number
  y: number
  form: Form
  vein: Vein
  /* The seam round it, where a flame loosens it. */
  line: readonly Spot[]
  /* Still in the stone. */
  there: boolean
  /* A slab lies over it. */
  buried: boolean
}

/* One of the few great rocks of a belt: its form, its place on the belt's round, and how it is turned. */
export interface Great {
  line: Outline
  /* Half its width in steps of space. */
  wide: number
  r: number
  a: number
  rate: number
  x: number
  y: number
  vx: number
  vy: number
  turn: number
  spin: number
  lodes: Lode[]
  /* A piece of its ground that will not hold for ever. */
  slab: Slab | null
  hue: number
}

function lodeAt(line: Outline, x: number, y: number, k: number, buried: boolean): Lode {
  const { seed, r } = line.shape
  const form = ((seed + k) % RIMS.length) as Form
  const top = (at: number): number => (buried ? Math.max(line.top(at), y - 1) : line.top(at))
  const way = Math.PI / 2 + (hash(seed, 69) < 0.5 ? -1 : 1) * 0.5 - (x / r) * 0.3
  return { x, y, form, buried, there: true, line: lineOf({ x, y, form }, top, LODES.step), vein: { x, y: y + 5, way, long: r * (0.42 + 0.2 * hash(seed, 70 + k)), seed: seed + k } }
}

/* What a rich rock bears: lumps that lie open, and one more under a slab beside his way. */
function richOf(line: Outline): Pick<Great, 'lodes' | 'slab'> {
  const { seed, r } = line.shape
  const lodes = LODES.at.map((share, k) => {
    const x = Math.round(share * r)
    return lodeAt(line, x, Math.round(line.top(x)) + 1, k, false)
  })
  const [a, b] = LODES.slab[hash(seed, 77) < 0.5 ? 0 : 1]
  const slab = slabOf((x) => line.top(x), Math.round(a * r), Math.round(b * r), LODES.deep, seed)
  const k = slab.was.length >> 1
  lodes.push(lodeAt(line, slab.x0 + k, Math.round(slab.was[k] + slab.deep[k]) + 1, LODES.at.length, true))
  return { lodes, slab }
}

/* Its ground after a lump has gone: a bowl he can walk through. */
export function hollow({ line }: Great, { x, y, form }: Lode): readonly [number, number] {
  const r = Math.ceil(widest(form))
  line.dig(x - r, (at) => {
    const u = (at - x) / r
    const a = Math.asin(Math.min(1, Math.sqrt(Math.max(0, 1 - u * u))))
    return y + Math.sin(a) ** 2 * rimAt(form, u < 0 ? Math.PI - a : a) * 0.86
  }, r * 2 + 1)
  return [x - r, x + r]
}

/* Its ground after the slab has gone, and what lay under it is open. */
export function bare({ line, slab, lodes }: Great): readonly [number, number] {
  if (slab === null) {
    return [0, 0]
  }
  slab.gone = true
  for (const l of lodes) {
    l.buried = false
  }
  line.dig(slab.x0, (x) => slab.was[x - slab.x0] + slab.deep[x - slab.x0], slab.was.length)
  return [slab.x0, slab.x1]
}

/* A lump is in its seam again, as if no one had touched it. */
export function mend(g: Great, lode: Lode): void {
  lode.there = true
  g.line.heal()
  if (g.slab?.gone === true) {
    bare(g)
  }
  for (const l of g.lodes) {
    if (!l.there) {
      hollow(g, l)
    }
  }
}

/* The great rocks of this star's belt between the worlds; none where it has none. */
export function familyOf(system: StorySystem): Great[] {
  const belt = system.belts.find((k) => k.kind === 'asteroid')
  if (belt === undefined) {
    return []
  }
  const { count, least, more, apart, aside, spin, seams } = FAMILY
  const salt = system.facts.sysId
  const at = hash(salt, 90) * TAU
  const rich = Math.floor(hash(salt, 91) * count)
  return Array.from({ length: count }, (_, k) => {
    const seed = salt * 7 + k * 131 + 5
    const line = new Outline({ seed, r: least + more * hash(seed, 1) })
    const wide = line.shape.r / OWN
    const rate = (spin[0] + spin[1] * hash(seed, 5)) * (hash(seed, 6) < 0.5 ? -1 : 1)
    return {
      line, wide, r: belt.r + (hash(seed, 2) - 0.5) * 2 * aside, a: at + ((k - (count - 1) / 2) * apart + (hash(seed, 3) - 0.5) * 20) / belt.r, rate: pace(belt.r),
      x: 0, y: 0, vx: 0, vy: 0, turn: hash(seed, 4) * TAU, spin: rate, hue: k,
      ...((k - rich + count) % count < seams ? richOf(line) : { lodes: [], slab: null }),
    }
  })
}

export function moveFamily(family: readonly Great[], t: number): void {
  for (const g of family) {
    const a = g.a + t * g.rate
    g.x = Math.cos(a) * g.r
    g.y = Math.sin(a) * g.r
    g.vx = -g.y * g.rate
    g.vy = g.x * g.rate
  }
}

/* The small stones of the belt leave room for them. */
export function makeRoom(family: readonly Great[], rocks: readonly Rock[]): void {
  for (const k of rocks) {
    for (const g of family) {
      const along = Math.atan2(Math.sin(k.a - g.a), Math.cos(k.a - g.a)) * g.r
      const out = k.r - g.r
      const far = Math.hypot(along, out)
      const room = g.wide * 1.3 + k.size + 8
      if (far < room) {
        const f = room / (far || 1)
        k.a = g.a + (along * f) / g.r
        k.r = g.r + (far === 0 ? room : out * f)
      }
    }
  }
}
