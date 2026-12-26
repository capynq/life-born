import { TAU } from '../../src/story/base/math'
import type { Blow } from '../../src/story/force/force'
import type { GroundKey } from '../../src/story/hands/finds'
import { Puffs } from '../../src/story/land/craft/puffs'
import { bakeGround } from '../../src/story/land/ground/bakeGround'
import { FORE, MIDDLE } from '../../src/story/land/ground/ground.constants'
import type { Ground, GroundAsk } from '../../src/story/land/ground/ground'
import type { Patch } from '../../src/story/land/view/groundView'
import { Here, type Cell } from '../../src/story/land/here'
import { besideWay } from '../../src/story/river/answer/arm'
import { RiverBook } from '../../src/story/river/keep/book'
import type { Course } from '../../src/story/river/keep/course'
import { RiverLog } from '../../src/story/river/keep/log'
import { PLUG } from '../../src/story/river/river.constants'
import { Rivers } from '../../src/story/river/rivers'
import { greenPrep } from './storyGround'

/* Life everywhere. */
const WAKE = [{ col: 680, row: 350, r: 4000 }]
/* So many grounds are looked at, each so far from the last. */
const LOOKS = { most: 12, apart: 431 } as const

export const bake = (cell: number, over: Partial<GroundAsk> = {}): Ground => bakeGround({ prep: greenPrep, cell, find: true, people: null, light: { x: 0.9, y: 0.4 }, time: 100, turn: 0, ship: MIDDLE, ...over })
export const keyOf = (g: Ground): GroundKey => ({ sysId: 5, slot: 2, moon: -1, spot: g.spot })
export const wetOf = (g: Ground): number => g.wet.reduce((n, k) => n + (k > 0 ? 1 : 0), 0)
export const at = (g: Ground, { col, row }: Cell): number => Math.round(row) * g.w + Math.round(col)
export const shove = (to: Cell): Blow => ({ force: 'push', at: { ...to }, dir: { x: 1, y: 0 }, reach: 19, strength: 1, by: 'pilot' })

/* The first cell from `from` on whose ground is as it is wanted: a test says what it needs and is not lost when the land changes. */
export function groundWhere(from: number, fits: (g: Ground, cell: number) => boolean): number {
  for (let k = 0; k < LOOKS.most; k++) {
    const cell = from + k * LOOKS.apart
    if (fits(bake(cell), cell)) {
      return cell
    }
  }
  throw new Error(`none of ${LOOKS.most} grounds from ${from} on is as it is wanted`)
}

/* A ground with its rivers and nobody on it; `life` is what lives there beside what the ground bears by itself. */
export function wild(g: Ground, log = new RiverLog(), life: readonly Patch[] = WAKE) {
  const here = new Here()
  here.ground = g
  const said = { year: 0, sent: [] as Blow[] }
  const rivers = new Rivers(here, new Puffs(), new RiverBook(log, () => said.year), () => undefined, (b) => void said.sent.push(b))
  rivers.arrive(g, keyOf(g), true)
  const go = (seconds: number, each: () => void = () => undefined): void => {
    for (let t = 0; t < seconds; t += 1 / 30) {
      each()
      rivers.step(1 / 30, life, null)
    }
  }
  const opens = (): void => {
    const mouth = { ...rivers.stone!.at }
    go(PLUG.heaves + 0.5, () => rivers.stone!.hit(shove(mouth), 1 / 30))
  }
  go(4)
  /* The first river as it was written down. */
  const course = (): Course => log.state![0].runs[0].course
  return { here, rivers, log, course, said, go, opens }
}

/* Where her fire can leave a river: over level, dry ground that goes away from it, and which way. */
export function leaves(here: Here, way: readonly Cell[]): { from: Cell; along(d: number): Cell } {
  for (let q = 0; q < 16; q++) {
    const a = (q / 16) * TAU
    const by = (k: Cell, d: number): Cell => ({ col: k.col + Math.cos(a) * d, row: k.row + Math.sin(a) * d * FORE })
    const goes = (k: Cell): boolean => [20, 30, 40, 50, 60, 70, 80].every((d) => {
      const to = by(k, d)
      return here.wet(to.col, to.row) === 0 && Math.abs(here.height(to.col, to.row) - here.height(k.col, k.row)) < 5 && besideWay([way], to, d * 0.8) === null
    })
    const from = way.find((k) => here.wet(k.col, k.row) > 0 && goes(k))
    if (from !== undefined) {
      return { from, along: (d) => by(from, d) }
    }
  }
  throw new Error('her fire cannot leave this river')
}

/* All cells of a kind that hang together with one of them; `seen` keeps what was looked at, so none is taken twice. */
export function hangs(g: Ground, from: number, is: (o: number) => boolean, seen = new Uint8Array(g.wet.length)): Int32Array {
  const all = g.wet.length
  const line = new Int32Array(all)
  let n = 0
  if (seen[from] === 0 && is(from)) {
    seen[from] = 1
    line[n++] = from
  }
  for (let k = 0; k < n; k++) {
    for (const j of [line[k] + 1, line[k] - 1, line[k] + g.w, line[k] - g.w]) {
      if (j >= 0 && j < all && seen[j] === 0 && is(j)) {
        seen[j] = 1
        line[n++] = j
      }
    }
  }
  return line.slice(0, n)
}

/* How large the largest patch of a kind is. */
export function largest(g: Ground, is: (o: number) => boolean): number {
  const seen = new Uint8Array(g.wet.length)
  let most = 0
  for (let o = 0; o < seen.length; o++) {
    most = seen[o] === 0 && is(o) ? Math.max(most, hangs(g, o, is, seen).length) : most
  }
  return most
}

/* A ground with a bowl in the way of its river, `long` cells below the lake. */
export function bowl(cell: number, long: number): Ground {
  const before = wild(bake(cell))
  before.opens()
  before.go(40)
  const { col, row } = before.rivers.live[0].s.way[long]
  const g = bake(cell)
  const deep = g.floor[Math.round(row) * g.w + Math.round(col)] - 9
  g.floor.forEach((h, o) => {
    if (Math.hypot((o % g.w) - col, (Math.floor(o / g.w) - row) / FORE) < 16) {
      g.floor[o] = Math.min(h, deep)
    }
  })
  return g
}
