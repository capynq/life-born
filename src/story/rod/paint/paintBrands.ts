import { hash } from '../../base/math'
import type { Screen } from '../../base/screen'
import { DARK_SMOKE } from '../../fire/fire.constants'
import type { Here, Standing } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import { spark } from '../../land/near/rings'
import { pool } from '../../land/view/pool'
import { paintFlame, swayOf } from '../../village/folk/fires'
import { EMBER, FLAME } from '../../village/folk/folk.constants'
import { fineFlame } from '../../village/folk/near/fineFlame'
import { paintPlume } from '../../village/folk/smoke'
import type { Brand, Burns, Scar } from '../answers/burns'
import { STAFF } from '../rod.constants'
import { TREE } from '../storm/storm.constants'

/* It catches, burns and sinks. */
const fierce = ({ t, lasts }: Brand): number => Math.min(1, t / 0.7, (lasts - t) / (lasts * 0.35))

/* The tongues of one: along a trunk, or up a crown. */
function tongues(p: Screen, here: Here, k: Brand, t: number): void {
  const much = fierce(k)
  const x = here.x(k.at.col)
  const y = here.y(k.at.row, k.at.col)
  const turn = k.log?.turn ?? 0
  const tree = k.log === null
  const n = tree ? 3 : 5
  for (let q = 0; q < n; q++) {
    const f = tree ? [-0.42, 0.42, 0][q] : q / (n - 1) - 0.5
    const wide = tree ? k.half * 2 : 20
    const at = { x: x + f * wide * (tree ? 1 : Math.cos(turn)), y: y - (tree ? 2 + 2 * hash(q, k.seed) : 3 - f * wide * Math.sin(turn) * 0.75) }
    const size = much * (tree ? 1.1 - Math.abs(f) : (0.65 + 0.5 * hash(q, k.seed)) * (1 - f * f))
    const to = { ...at, half: tree ? 1.4 + 3.2 * size : 1.6 + 2.2 * size, high: Math.max(3, k.high * size * (0.85 + 0.2 * Math.sin(t * 3 + q))) }
    if (p instanceof NearScreen && p.fine > 1) {
      fineFlame(p, to, t + q * 1.3, k.seed + q)
    } else {
      paintFlame(Math.round(to.x), Math.round(to.y), to.half, to.high, t + q * 1.3, k.seed + q, (i, j, c) => p.ink(i, j, c))
    }
  }
}

/* The crown of a tree that burned, black and then green again. */
function blackens(p: Screen, here: Here, { at, s }: Scar): void {
  const [x, y] = [here.x(at.col), here.y(at.row, at.col)]
  const much = 0.62 * Math.min(1, s / TREE.fades, (TREE.black - s) / 2)
  p.veil(x - 7, y - at.high - 1, x + 7, y, STAFF.dark, (X, Y) => (((X - x) / 6) ** 2 + ((Y - y + at.high * 0.52) / (at.high * 0.52)) ** 2 < 1 ? much : 0))
}

export function standingBrands(p: Screen, here: Here, { brands, scars }: Burns, t: number): Standing[] {
  return [...scars.map((k) => ({ row: k.at.row + 0.8, paint: () => blackens(p, here, k) })), ...brands.map((k) => ({
    row: k.at.row + 1.5,
    paint: () => {
      paintPlume(p, { x: here.x(k.at.col) + 1, y: here.y(k.at.row, k.at.col) - k.high - 4, high: 52, from: 3, to: 11, seed: k.seed, row: k.at.row + 1.5, ink: DARK_SMOKE, much: fierce(k) * 0.8 }, t, here)
      tongues(p, here, k, t)
    },
  }))]
}

/* Their light on the ground. */
export function glowBrands(p: Screen, here: Here, { brands }: Burns, t: number): void {
  for (const k of brands) {
    const much = fierce(k) * swayOf(t, k.seed)
    const [x, y] = [here.x(k.at.col), here.y(k.at.row, k.at.col)]
    pool(p, x, y + 3, 40, FLAME[1], 0.5 * much, 6)
    p.glow(x, y - k.high * 0.5, 15, FLAME[1], 0.4 * much, 5)
    for (let q = 0; q < 4; q++) {
      const up = (t * (0.5 + 0.2 * hash(q, 5)) + hash(q, k.seed)) % 1
      spark(p, x + (hash(q, k.seed + 8) - 0.5) * k.half * 2 + Math.sin(t * 2.4 + q * 2) * 3, y - k.high * 0.6 - up * 34, EMBER, (1 - up) * much)
    }
  }
}

export const brandLights = (here: Here, { brands }: Burns): { x: number; y: number; r: number; much: number }[] => brands.map((k) => ({ x: here.x(k.at.col), y: here.y(k.at.row, k.at.col), r: 70, much: 0.8 * fierce(k) }))
