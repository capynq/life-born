import { hash32 } from '../../sim/rng'
import { BLOCKS, CORE, FAR, FARMS, MELT_REACH, NEAR, PAD, PART_SALT, PLAN, SIZE, STREET, SUBURB, TOWN_DOMES, TOWN_PAD, TOWN_WALL, TOWN_WORKS } from './colonies.constants'

/* What a colony is built of, laid flat on the ground round its middle, in radii of the globe: `a` east, `b` north. */
export const PART = { field: 0, melt: 1, wall: 2, tube: 3, crack: 4, bridge: 5, deck: 6, pad: 7, panels: 8, glass: 9, farm: 10, dome: 11, hall: 12, block: 13 } as const

export interface Part {
  kind: number
  a: number
  b: number
  /* Half its width and height, and its turn; a line runs from (a, b) to (w, h). */
  w: number
  h: number
  turn: number
  /* How grown the colony is when it is built. */
  from: number
  /* Its own chance, 0 to 1: its light's moment at dusk, its colours. */
  own: number
  core: boolean
}

const UNIT = 1 / 4294967296
const TAU = 2 * Math.PI

interface Spot {
  a: number
  b: number
  way: number
  size: number
  own: number
}

/* Spots round the middle, handed out far apart from one another, so a colony grows on all sides at once. */
function ringOf(seed: number, salt: number, n: number, ring: { at: number; size: number; more: number }, skip: number): Spot[] {
  const first = hash32(seed, salt) * UNIT * TAU
  return Array.from({ length: n }, (_, k) => {
    const h = hash32(seed, salt + 1 + k)
    const way = first + (TAU * ((k * skip) % n)) / n + ((h & 255) / 255 - 0.5) * (1.6 / n)
    const at = ring.at * (0.94 + 0.12 * (((h >>> 8) & 255) / 255))
    return { a: Math.cos(way) * at, b: Math.sin(way) * at, way, size: ring.size + ring.more * (((h >>> 16) & 255) / 255), own: ((h >>> 24) & 255) / 255 }
  })
}

export type Stands = (a: number, b: number) => boolean

class Builder {
  readonly parts: Part[] = []
  private readonly works: Part[][] = []

  constructor(private readonly stands: Stands) {}

  part(kind: number, a: number, b: number, w: number, h: number, turn = 0, own = 0.5, core = false): Part {
    return { kind, a: a * SIZE, b: b * SIZE, w: w * SIZE, h: h * SIZE, turn, from: 0, own, core }
  }

  /* One step of building: all of it or, where its last part finds no ground, none. The middle always stands. */
  step(...parts: Part[]): boolean {
    const last = parts[parts.length - 1]
    const r = 0.75 * Math.max(last.w, last.h)
    if (this.works.length > 0 && ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([x, y]) => this.stands(last.a + x, last.b + y))) {
      return false
    }
    this.works.push(parts)
    return true
  }

  /* The first `atOnce` steps stand from the start; the rest follow evenly, the last at a colony full grown. */
  done(atOnce: number): Part[] {
    const rest = this.works.length - atOnce
    this.works.forEach((parts, k) => {
      for (const part of parts) {
        part.from = k < atOnce ? 0 : (k - atOnce + 1) / (rest + 0.5)
        this.parts.push(part)
      }
    })
    return this.parts.sort((p, q) => p.kind - q.kind || q.b - p.b)
  }
}

/* Domes joined by tubes on packed ground, with fields of panels and landing pads. */
function rock(seed: number, make: Builder): Part[] {
  const near = ringOf(seed, PART_SALT, 6, NEAR, 5)
  const far = ringOf(seed, PART_SALT + 20, 10, FAR, 3)
  make.step(make.part(PART.field, 0, 0, NEAR.at + 0.045, NEAR.at + 0.045), make.part(PART.dome, 0, 0, CORE, CORE, 0, 0.5, true))
  const dome = (s: Spot, to: Spot | null): boolean => make.step(make.part(PART.tube, s.a, s.b, to?.a ?? 0, to?.b ?? 0), make.part(PART.dome, s.a, s.b, s.size, s.size, 0, s.own))
  const closest = (s: Spot): Spot => near.reduce((best, n) => (Math.hypot(n.a - s.a, n.b - s.b) < Math.hypot(best.a - s.a, best.b - s.b) ? n : best))
  near.forEach((s, k) => {
    if (k === 2 || k === 4) {
      make.step(make.part(k === 2 ? PART.pad : PART.panels, s.a * 1.05, s.b * 1.05, k === 2 ? PAD : 0.042, k === 2 ? PAD : 0.026, s.way + Math.PI / 2, s.own))
    } else {
      dome(s, null)
    }
  })
  far.forEach((s, k) => {
    if (k % 4 === 1) {
      make.step(make.part(PART.panels, s.a, s.b, 0.05, 0.03, s.way + Math.PI / 2, s.own))
    } else if (k === 6) {
      make.step(make.part(PART.pad, s.a, s.b, PAD * 0.9, PAD * 0.9, s.way, s.own))
    } else {
      dome(s, closest(s))
    }
  })
  return make.done(3)
}

/* Warm halls sunk in melted ice, lights along the cracks between them. */
function ice(seed: number, make: Builder): Part[] {
  const hall = (a: number, b: number, r: number, way: number, own: number, core: boolean): Part[] => [make.part(PART.melt, a, b, r * MELT_REACH, r * MELT_REACH), make.part(PART.hall, a, b, r, r, way, own, core)]
  make.step(...hall(0, 0, CORE * 1.05, 0.2, 0.5, true))
  ringOf(seed, PART_SALT, 6, NEAR, 5).forEach((s, k) => {
    if (k === 3) {
      make.step(make.part(PART.pad, s.a, s.b, PAD, PAD, s.way, s.own))
    } else {
      make.step(make.part(PART.crack, 0, 0, s.a, s.b, 0, s.own), ...hall(s.a, s.b, s.size, s.way, s.own, false))
    }
  })
  ringOf(seed, PART_SALT + 20, 9, FAR, 4).forEach((s, k) => {
    const bend = s.way + (k % 2 === 0 ? 0.3 : -0.3)
    make.step(make.part(PART.crack, Math.cos(bend) * NEAR.at * 0.7, Math.sin(bend) * NEAR.at * 0.7, s.a, s.b, 0, s.own), ...hall(s.a, s.b, s.size, s.way, s.own, false))
  })
  return make.done(3)
}

/* A walled town of sand domes, long greenhouses to one side of it and panels to the other. */
function desert(seed: number, make: Builder): Part[] {
  const side = (hash32(seed, PART_SALT + 1) & 1) === 0 ? 1 : -1
  const tilt = ((hash32(seed, PART_SALT + 2) & 255) / 255 - 0.5) * 0.5
  const c = Math.cos(tilt)
  const s = Math.sin(tilt)
  make.step(make.part(PART.wall, 0, 0, TOWN_WALL, TOWN_WALL), make.part(PART.dome, 0, 0, CORE * 0.72, CORE * 0.72, 0, 0.5, true))
  const domes = ringOf(seed, PART_SALT, 6, TOWN_DOMES, 5)
  for (const work of TOWN_WORKS) {
    if (typeof work === 'number') {
      make.step(make.part(PART.dome, domes[work].a, domes[work].b, domes[work].size, domes[work].size, 0, domes[work].own))
    } else if (work === 'pad') {
      make.step(make.part(PART.pad, side * TOWN_PAD.a * c - TOWN_PAD.b * s, TOWN_PAD.b * c + side * TOWN_PAD.a * s, PAD, PAD, tilt, TOWN_PAD.own))
    } else if (work === 'suburb') {
      make.step(make.part(PART.wall, side * SUBURB.a, SUBURB.b, SUBURB.wall, SUBURB.wall), make.part(PART.dome, side * SUBURB.a, SUBURB.b, SUBURB.dome, SUBURB.dome, 0, SUBURB.own))
    } else {
      const [kind, a, b, w, h, own] = work
      make.step(make.part(PART[kind], side * a * c - b * s, side * a * s + b * c, w, h, tilt, own))
    }
  }
  return make.done(4)
}

/* A town in the open air: roofs along streets, and a quilt of fields about it. */
function garden(seed: number, make: Builder): Part[] {
  const turn = ((hash32(seed, PART_SALT) & 255) / 255 - 0.5) * 0.7
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const put = (kind: number, u: number, v: number, w: number, h: number, way: number, own: number, core = false): Part => make.part(kind, u * c - v * s, u * s + v * c, w, h, way, own, core)
  const chance = (k: number): number => hash32(seed, PART_SALT + 40 + k) * UNIT
  make.step(put(PART.field, 0, 0, 0.066, 0.066, turn, 0.5), put(PART.block, 0, 0, 0.022, 0.06, 0, 0.5, true))
  BLOCKS.forEach(([i, j], k) => {
    const far = Math.hypot(i, j)
    make.step(put(PART.field, i * STREET, j * STREET, 0.034, 0.034, turn, 0.5), put(PART.block, i * STREET, j * STREET, 0.0135 + 0.003 * chance(k), Math.max(0.012, 0.042 - 0.012 * far) * (0.7 + 0.6 * chance(k + 20)), 0, chance(k + 60)))
    if (k % 2 === 1 && FARMS[k >> 1] !== undefined) {
      const [u, v] = FARMS[k >> 1]
      make.step(put(PART.farm, u, v, 0.05, 0.036, turn + (k % 4 === 1 ? 0 : Math.PI / 2), chance(k + 90)))
    }
  })
  return make.done(6)
}

/* Round decks moored together over a shelf, on a world with no ground to stand on. */
function raft(seed: number, make: Builder): Part[] {
  make.step(make.part(PART.deck, 0, 0, CORE * 1.35, CORE * 1.35), make.part(PART.dome, 0, 0, CORE * 0.8, CORE * 0.8, 0, 0.5, true))
  const near = ringOf(seed, PART_SALT, 6, NEAR, 5)
  const put = (s: Spot, to: Spot | null, k: number): void => {
    const top = k % 3 === 2 ? make.part(PART.glass, s.a, s.b, s.size * 0.85, s.size * 0.6, s.way, s.own) : k % 5 === 1 ? make.part(PART.pad, s.a, s.b, s.size * 0.9, s.size * 0.9, s.way, s.own) : make.part(PART.dome, s.a, s.b, s.size * 0.72, s.size * 0.72, 0, s.own)
    make.step(make.part(PART.bridge, s.a, s.b, to?.a ?? 0, to?.b ?? 0), make.part(PART.deck, s.a, s.b, s.size * 1.15, s.size * 1.15), top)
  }
  near.forEach((s, k) => put(s, null, k))
  ringOf(seed, PART_SALT + 20, 9, FAR, 4).forEach((s, k) => put(s, near.reduce((best, n) => (Math.hypot(n.a - s.a, n.b - s.b) < Math.hypot(best.a - s.a, best.b - s.b) ? n : best)), k + 1))
  return make.done(3)
}

const PLANS: Record<number, (seed: number, make: Builder) => Part[]> = { [PLAN.rock]: rock, [PLAN.ice]: ice, [PLAN.desert]: desert, [PLAN.garden]: garden, [PLAN.raft]: raft }

export function partsOf(plan: number, seed: number, stands: Stands): Part[] {
  return PLANS[plan](seed, new Builder(stands))
}
