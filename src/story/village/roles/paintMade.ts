import { mix, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { paintLoad } from '../../hands/things/load'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here, Standing } from '../../land/here'
import { NearScreen } from '../../land/near/nearScreen'
import type { Place } from '../folk/place'
import { FORGE } from '../village.constants'
import type { Plant } from './crafts'
import { nearAnvil, nearEmbers, nearPlant } from './nearMade'
import { ANVIL, EMBERS, HAFT, HAND, HEART, LEAF, PETALS, PLANT, STEEL, WORK } from './roles.constants'

const ANVIL_INKS = { s: STEEL[0], S: STEEL[1], d: STEEL[2], w: HAFT } as const

function paintAnvil(p: Screen, at: Cell, here: Here): void {
  if (p instanceof NearScreen && p.fine > 1) {
    nearAnvil(p, at, here)
    return
  }
  const [x, y] = [Math.round(here.x(at.col)), Math.round(here.y(at.row, at.col))]
  ANVIL.forEach((row, j) => [...row].forEach((k, i) => {
    const c = ANVIL_INKS[k as keyof typeof ANVIL_INKS]
    if (c !== undefined && !here.hides(x - 3 + i, y - 4 + j, at.row)) {
      p.ink(x - 3 + i, y - 4 + j, c)
    }
  }))
}

/* It comes up out of the worked ground, first the stem, then its leaves, then it opens. */
function paintPlant(p: Screen, k: Plant, here: Here, dye: RGB): void {
  const f = Math.min(1, k.since / WORK.plant.grows)
  const c = [dye, ...PETALS][k.n % (PETALS.length + 1)]
  if (p instanceof NearScreen && p.fine > 1) {
    nearPlant(p, k, here, f, c)
    return
  }
  const [x, y] = [Math.round(here.x(k.col)), Math.round(here.y(k.row, k.col))]
  if (here.hides(x, y - 2, k.row)) {
    return
  }
  for (let i = -2; i <= 2; i++) {
    p.ink(x + i, y + (Math.abs(i) === 2 ? 0 : 1), HAFT, 0.55)
  }
  const high = Math.round((PLANT.stem + (k.n % PLANT.more)) * Math.min(1, f * 1.5))
  for (let j = 0; j < high; j++) {
    p.ink(x, y - j, LEAF[1])
  }
  if (f > 0.35) {
    for (const [i, j] of [[-1, 2], [-2, 3], [1, 3], [2, 4]]) {
      p.ink(x + i, y - Math.min(j, high), LEAF[0])
    }
  }
  if (f > 0.7) {
    const wide = f > 0.9 ? 2 : 1
    for (let j = -wide; j <= wide; j++) {
      for (let i = -wide; i <= wide; i++) {
        if (Math.abs(i) + Math.abs(j) <= wide) {
          p.ink(x + i, y - high + j, i === 0 && j === 0 ? HEART : c)
        }
      }
    }
  }
}

/* The fire at the back of the workshop, breathing slowly. */
function paintEmbers(p: Screen, forge: Cell, here: Here, t: number): void {
  const x = Math.round(here.x(forge.col)) + FORGE.mouth.off
  const y = Math.round(here.y(forge.row + FORGE.hd * FORE, forge.col))
  const a = 0.75 + 0.2 * Math.sin(t * 2.1)
  if (p instanceof NearScreen && p.fine > 1) {
    if (!here.hides(x, y - 2, forge.row + FORGE.hd * FORE)) {
      nearEmbers(p, x, y, a)
    }
    return
  }
  for (const [i, j] of [[-1, 0], [0, 0], [1, 0], [0, 1], [-1, 1]]) {
    if (!here.hides(x + i, y - 2 - j, forge.row + FORGE.hd * FORE)) {
      p.ink(x + i, y - 2 - j, EMBERS[j], a)
    }
  }
}

/* What the hands of the day have made in a village, and what is in the air between him and one of them. */
export function madeIn(p: Screen, { crafts, giving, hamlet, folk }: Place, here: Here, t: number): Standing[] {
  const dye = folk[0]?.looks.dye.c ?? PETALS[0]
  const out: Standing[] = [
    ...[...crafts.anvils.values()].map((at) => ({ row: at.row, paint: () => paintAnvil(p, at, here) })),
    ...crafts.plants.map((k) => ({ row: k.row, paint: () => paintPlant(p, k, here, dye) })),
  ]
  const forge = hamlet.keepsakes?.forge ?? null
  if (forge !== null) {
    out.push({ row: forge.row + FORGE.hd * FORE + 0.5, paint: () => paintEmbers(p, forge, here, t) })
  }
  const { flight } = giving
  if (flight !== null) {
    const { from, to, item } = flight
    const f = Math.min(1, flight.t)
    const x = mix(here.x(from.x), here.x(to.col), f)
    const y = mix(here.flat(from.y), here.y(to.row, to.col) - HAND.from, f) - Math.sin(f * Math.PI) * HAND.arc
    out.push({ row: to.row + 1, paint: () => p.carry(x, y, () => paintLoad(p, item, x, y, t)) })
  }
  return out
}
